-- Up Migration
-- M4: Competitions, Competition Tasks & Participants, Admin Student Provisioning & Status Helpers

CREATE TABLE public.competitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  rules_md text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'active', 'ended', 'results_published', 'archived')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reward_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_competitions_dates CHECK (ends_at > starts_at)
);

CREATE INDEX idx_competitions_status_dates ON public.competitions (status, starts_at, ends_at);

CREATE TRIGGER trg_competitions_updated_at
  BEFORE UPDATE ON public.competitions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.competition_tasks (
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  points_multiplier numeric(4,2) NOT NULL DEFAULT 1.00 CHECK (points_multiplier > 0),
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (competition_id, task_id)
);

CREATE TABLE public.competition_participants (
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score integer NOT NULL DEFAULT 0,
  rank integer,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (competition_id, user_id)
);

CREATE INDEX idx_competition_participants_score ON public.competition_participants (competition_id, score DESC, joined_at ASC);

ALTER TABLE public.submissions
  ADD CONSTRAINT fk_submissions_competition
  FOREIGN KEY (competition_id) REFERENCES public.competitions(id) ON DELETE SET NULL;

-- Extend evaluate_submission to update competition_participants.score when submission.competition_id is linked
CREATE OR REPLACE FUNCTION public.evaluate_submission(
  p_submission_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_feedback_md text,
  p_rubric_scores jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_sub record;
  v_review_id uuid;
  v_new_sub_status public.submission_status;
  v_xp_awarded integer := 0;
  v_fb_awarded integer := 0;
  v_fb_id uuid;
  v_ledger_id uuid;
  v_ach record;
  v_stats record;
  v_today date := CURRENT_DATE;
  v_streak integer;
  v_req_count integer;
  v_domain_total integer;
  v_domain_done integer;
  v_comp_mult numeric(4,2);
  v_comp_points integer;
BEGIN
  IF p_decision NOT IN ('approved', 'rejected', 'changes_requested') THEN
    RAISE EXCEPTION 'INVALID_DECISION: %', p_decision;
  END IF;

  IF NOT app.is_active_user() THEN
    RAISE EXCEPTION 'ACCOUNT_INACTIVE: Active account required';
  END IF;

  SELECT s.*, t.xp_reward, t.first_blood_bonus_xp, t.is_first_blood_eligible,
         t.evaluation_mode, l.domain_id, d.is_onboarding
  INTO v_sub
  FROM public.submissions s
  JOIN public.tasks t ON t.id = s.task_id
  JOIN public.levels l ON l.id = t.level_id
  JOIN public.domains d ON d.id = l.domain_id
  WHERE s.id = p_submission_id
  FOR UPDATE OF s;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Submission not found';
  END IF;

  IF p_reviewer_id IS NULL THEN
    IF v_sub.evaluation_mode <> 'auto' OR v_sub.user_id <> app.current_user_id() THEN
      RAISE EXCEPTION 'FORBIDDEN: Only auto-evaluated own submissions may skip reviewer';
    END IF;
  ELSE
    IF p_reviewer_id <> app.current_user_id() THEN
      RAISE EXCEPTION 'FORBIDDEN: Reviewer mismatch';
    END IF;
    IF NOT (
      app.has_role('evaluator')
      OR app.has_role('training_admin')
      OR app.has_role('super_admin')
      OR app.manages_task_domain(v_sub.task_id)
    ) THEN
      RAISE EXCEPTION 'FORBIDDEN: Insufficient role to review submission';
    END IF;
  END IF;

  IF v_sub.status NOT IN ('pending', 'under_review') THEN
    RAISE EXCEPTION 'ALREADY_REVIEWED: Submission has already been evaluated';
  END IF;

  v_new_sub_status := CASE
    WHEN p_decision = 'approved' THEN 'approved'::public.submission_status
    ELSE 'rejected'::public.submission_status
  END;

  INSERT INTO public.submission_reviews (submission_id, reviewer_id, decision, feedback_md, rubric_scores)
  VALUES (v_sub.id, p_reviewer_id, p_decision, p_feedback_md, COALESCE(p_rubric_scores, '{}'::jsonb))
  RETURNING id INTO v_review_id;

  UPDATE public.submissions
  SET status = v_new_sub_status,
      evaluated_at = now()
  WHERE id = v_sub.id;

  IF p_decision = 'approved' THEN
    INSERT INTO public.user_task_progress (user_id, task_id, status, started_at, completed_at, last_activity_at)
    VALUES (v_sub.user_id, v_sub.task_id, 'completed', now(), now(), now())
    ON CONFLICT (user_id, task_id)
    DO UPDATE SET
      status = 'completed',
      completed_at = COALESCE(public.user_task_progress.completed_at, now()),
      last_activity_at = now();

    IF v_sub.is_onboarding THEN
      UPDATE public.profiles
      SET onboarding_completed_at = COALESCE(onboarding_completed_at, now())
      WHERE id = v_sub.user_id;
    END IF;

    IF v_sub.xp_reward > 0 THEN
      INSERT INTO public.xp_ledger (
        user_id, domain_id, task_id, submission_id, competition_id,
        event_type, xp_delta, idempotency_key, created_by
      ) VALUES (
        v_sub.user_id, v_sub.domain_id, v_sub.task_id, v_sub.id, v_sub.competition_id,
        'task_completion', v_sub.xp_reward,
        'task_xp:' || v_sub.user_id || ':' || v_sub.task_id, p_reviewer_id
      )
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id INTO v_ledger_id;

      IF v_ledger_id IS NOT NULL THEN
        v_xp_awarded := v_xp_awarded + v_sub.xp_reward;
      END IF;
    END IF;

    IF v_sub.is_first_blood_eligible AND v_sub.first_blood_bonus_xp > 0 THEN
      INSERT INTO public.challenge_winners (task_id, user_id, submission_id, win_type, awarded_xp)
      VALUES (v_sub.task_id, v_sub.user_id, v_sub.id, 'first_blood', v_sub.first_blood_bonus_xp)
      ON CONFLICT (task_id, win_type) DO NOTHING
      RETURNING id INTO v_fb_id;

      IF v_fb_id IS NOT NULL THEN
        INSERT INTO public.xp_ledger (
          user_id, domain_id, task_id, submission_id, competition_id,
          event_type, xp_delta, idempotency_key, created_by
        ) VALUES (
          v_sub.user_id, v_sub.domain_id, v_sub.task_id, v_sub.id, v_sub.competition_id,
          'first_blood_bonus', v_sub.first_blood_bonus_xp,
          'first_blood:' || v_sub.task_id, p_reviewer_id
        )
        ON CONFLICT (idempotency_key) DO NOTHING;

        v_fb_awarded := v_sub.first_blood_bonus_xp;
      END IF;
    END IF;

    INSERT INTO public.user_stats (user_id) VALUES (v_sub.user_id) ON CONFLICT (user_id) DO NOTHING;
    SELECT * INTO v_stats FROM public.user_stats WHERE user_id = v_sub.user_id FOR UPDATE;

    v_streak := CASE
      WHEN v_stats.last_active_date = v_today THEN GREATEST(v_stats.current_streak_days, 1)
      WHEN v_stats.last_active_date = v_today - 1 THEN v_stats.current_streak_days + 1
      ELSE 1
    END;

    UPDATE public.user_stats
    SET total_xp = total_xp + v_xp_awarded + v_fb_awarded,
        weekly_xp = weekly_xp + v_xp_awarded + v_fb_awarded,
        tasks_completed = tasks_completed + 1,
        first_blood_count = first_blood_count + (CASE WHEN v_fb_awarded > 0 THEN 1 ELSE 0 END),
        current_streak_days = v_streak,
        longest_streak_days = GREATEST(longest_streak_days, v_streak),
        last_active_date = v_today,
        updated_at = now()
    WHERE user_id = v_sub.user_id;

    INSERT INTO public.user_domain_stats (user_id, domain_id, domain_xp, tasks_completed, updated_at)
    VALUES (v_sub.user_id, v_sub.domain_id, v_xp_awarded + v_fb_awarded, 1, now())
    ON CONFLICT (user_id, domain_id)
    DO UPDATE SET
      domain_xp = public.user_domain_stats.domain_xp + v_xp_awarded + v_fb_awarded,
      tasks_completed = public.user_domain_stats.tasks_completed + 1,
      updated_at = now();

    -- Update competition participant score if submission belongs to an active competition task
    IF v_sub.competition_id IS NOT NULL THEN
      SELECT ct.points_multiplier INTO v_comp_mult
      FROM public.competition_tasks ct
      JOIN public.competitions c ON c.id = ct.competition_id
      WHERE ct.competition_id = v_sub.competition_id
        AND ct.task_id = v_sub.task_id
        AND c.status = 'active';

      IF FOUND THEN
        v_comp_points := ROUND((v_xp_awarded + v_fb_awarded) * v_comp_mult)::integer;
        UPDATE public.competition_participants
        SET score = score + v_comp_points
        WHERE competition_id = v_sub.competition_id AND user_id = v_sub.user_id;
      END IF;
    END IF;

    -- Evaluate achievements
    SELECT * INTO v_stats FROM public.user_stats WHERE user_id = v_sub.user_id;
    FOR v_ach IN SELECT * FROM public.achievements WHERE is_active = true LOOP
      IF EXISTS (
        SELECT 1 FROM public.user_achievements ua
        WHERE ua.user_id = v_sub.user_id AND ua.achievement_id = v_ach.id
      ) THEN
        CONTINUE;
      END IF;

      IF v_ach.rule_type = 'tasks_completed_count' THEN
        v_req_count := COALESCE((v_ach.rule_config->>'count')::integer, 1);
        IF v_stats.tasks_completed >= v_req_count THEN
          INSERT INTO public.user_achievements (user_id, achievement_id)
          VALUES (v_sub.user_id, v_ach.id) ON CONFLICT DO NOTHING;
          IF v_ach.xp_bonus > 0 THEN
            INSERT INTO public.xp_ledger (
              user_id, domain_id, event_type, xp_delta, idempotency_key, created_by
            ) VALUES (
              v_sub.user_id, v_sub.domain_id, 'achievement_bonus', v_ach.xp_bonus,
              'ach_xp:' || v_sub.user_id || ':' || v_ach.id, p_reviewer_id
            ) ON CONFLICT (idempotency_key) DO NOTHING;
            UPDATE public.user_stats
            SET total_xp = total_xp + v_ach.xp_bonus,
                weekly_xp = weekly_xp + v_ach.xp_bonus,
                updated_at = now()
            WHERE user_id = v_sub.user_id;
          END IF;
        END IF;
      ELSIF v_ach.rule_type = 'first_blood_count' THEN
        v_req_count := COALESCE((v_ach.rule_config->>'count')::integer, 1);
        IF v_stats.first_blood_count >= v_req_count THEN
          INSERT INTO public.user_achievements (user_id, achievement_id)
          VALUES (v_sub.user_id, v_ach.id) ON CONFLICT DO NOTHING;
          IF v_ach.xp_bonus > 0 THEN
            INSERT INTO public.xp_ledger (
              user_id, domain_id, event_type, xp_delta, idempotency_key, created_by
            ) VALUES (
              v_sub.user_id, v_sub.domain_id, 'achievement_bonus', v_ach.xp_bonus,
              'ach_xp:' || v_sub.user_id || ':' || v_ach.id, p_reviewer_id
            ) ON CONFLICT (idempotency_key) DO NOTHING;
            UPDATE public.user_stats
            SET total_xp = total_xp + v_ach.xp_bonus,
                weekly_xp = weekly_xp + v_ach.xp_bonus,
                updated_at = now()
            WHERE user_id = v_sub.user_id;
          END IF;
        END IF;
      ELSIF v_ach.rule_type = 'domain_completed' THEN
        SELECT count(*)::integer INTO v_domain_total
        FROM public.tasks t JOIN public.levels l ON l.id = t.level_id
        WHERE l.domain_id = v_sub.domain_id AND t.status = 'published' AND l.status = 'published';

        SELECT count(*)::integer INTO v_domain_done
        FROM public.user_task_progress utp
        JOIN public.tasks t ON t.id = utp.task_id
        JOIN public.levels l ON l.id = t.level_id
        WHERE l.domain_id = v_sub.domain_id AND utp.user_id = v_sub.user_id AND utp.status = 'completed';

        IF NOT v_sub.is_onboarding AND v_domain_total > 0 AND v_domain_done >= v_domain_total THEN
          INSERT INTO public.user_achievements (user_id, achievement_id)
          VALUES (v_sub.user_id, v_ach.id) ON CONFLICT DO NOTHING;
          IF v_ach.xp_bonus > 0 THEN
            INSERT INTO public.xp_ledger (
              user_id, domain_id, event_type, xp_delta, idempotency_key, created_by
            ) VALUES (
              v_sub.user_id, v_sub.domain_id, 'achievement_bonus', v_ach.xp_bonus,
              'ach_xp:' || v_sub.user_id || ':' || v_ach.id, p_reviewer_id
            ) ON CONFLICT (idempotency_key) DO NOTHING;
            UPDATE public.user_stats
            SET total_xp = total_xp + v_ach.xp_bonus,
                weekly_xp = weekly_xp + v_ach.xp_bonus,
                updated_at = now()
            WHERE user_id = v_sub.user_id;
          END IF;
        END IF;
      END IF;
    END LOOP;
  ELSE
    INSERT INTO public.user_task_progress (user_id, task_id, status, started_at, last_activity_at)
    VALUES (v_sub.user_id, v_sub.task_id, 'changes_requested', now(), now())
    ON CONFLICT (user_id, task_id)
    DO UPDATE SET
      status = 'changes_requested',
      last_activity_at = now();
  END IF;

  RETURN jsonb_build_object(
    'review_id', v_review_id,
    'submission_id', v_sub.id,
    'status', v_new_sub_status,
    'xp_awarded', v_xp_awarded,
    'first_blood_awarded', v_fb_awarded
  );
END;
$$;

-- Controlled Admin Student Provisioning (creates invited auth.users + profile + student role + stats)
CREATE OR REPLACE FUNCTION public.admin_provision_student(
  p_email text,
  p_full_name text,
  p_username text DEFAULT NULL,
  p_cohort_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, app, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_norm_email text;
BEGIN
  IF NOT app.is_active_user() OR NOT (app.has_role('training_admin') OR app.has_role('super_admin')) THEN
    RAISE EXCEPTION 'FORBIDDEN: Only training_admin or super_admin may provision students';
  END IF;

  v_norm_email := lower(btrim(p_email));
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_norm_email) THEN
    RAISE EXCEPTION 'EMAIL_EXISTS: A user with this email already exists';
  END IF;

  v_user_id := gen_random_uuid();

  INSERT INTO auth.users (id, email, email_verified, name)
  VALUES (v_user_id, v_norm_email, false, NULLIF(btrim(COALESCE(p_full_name, '')), ''));

  INSERT INTO public.profiles (id, email, username, full_name, status)
  VALUES (
    v_user_id,
    v_norm_email,
    NULLIF(btrim(COALESCE(p_username, '')), ''),
    NULLIF(btrim(COALESCE(p_full_name, '')), ''),
    'invited'
  );

  INSERT INTO public.user_roles (user_id, role, granted_by)
  VALUES (v_user_id, 'student', app.current_user_id());

  INSERT INTO public.notification_preferences (user_id) VALUES (v_user_id);
  INSERT INTO public.user_stats (user_id) VALUES (v_user_id);

  IF p_cohort_id IS NOT NULL THEN
    INSERT INTO public.cohort_members (cohort_id, user_id)
    VALUES (p_cohort_id, v_user_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_provision_student(text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_provision_student(text, text, text, uuid) TO app_user;

-- Controlled Admin Student Status Transition
CREATE OR REPLACE FUNCTION public.admin_update_student_status(
  p_student_id uuid,
  p_status public.account_status,
  p_reason text
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_before public.profiles;
  v_after public.profiles;
  v_actor_role public.app_role;
BEGIN
  IF NOT app.is_active_user() OR NOT (app.has_role('training_admin') OR app.has_role('super_admin')) THEN
    RAISE EXCEPTION 'FORBIDDEN: Only training_admin or super_admin may update account status';
  END IF;

  IF NOT app.has_role('super_admin') AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = p_student_id AND role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: training_admin cannot change super_admin account status';
  END IF;

  SELECT * INTO v_before FROM public.profiles WHERE id = p_student_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: Student profile not found';
  END IF;

  UPDATE public.profiles
  SET status = p_status, updated_at = now()
  WHERE id = p_student_id
  RETURNING * INTO v_after;

  v_actor_role := CASE WHEN app.has_role('super_admin') THEN 'super_admin'::public.app_role ELSE 'training_admin'::public.app_role END;
  PERFORM public.record_audit_log(
    v_actor_role,
    'student.status_changed',
    'profile',
    p_student_id,
    jsonb_build_object('status', v_before.status),
    jsonb_build_object('status', v_after.status, 'reason', p_reason),
    NULL
  );

  RETURN v_after;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_student_status(uuid, public.account_status, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_student_status(uuid, public.account_status, text) TO app_user;

-- RLS & Grants for Competitions
ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_participants ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.competitions, public.competition_tasks, public.competition_participants
  TO app_user;

CREATE POLICY "competitions_select" ON public.competitions FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    status IN ('scheduled', 'active', 'ended', 'results_published')
    OR app.has_role('event_manager')
    OR app.has_role('training_admin')
    OR app.has_role('super_admin')
  )
);

CREATE POLICY "competitions_write_manager" ON public.competitions FOR ALL TO app_user
  USING (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  )
  WITH CHECK (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  );

CREATE POLICY "competition_tasks_select" ON public.competition_tasks FOR SELECT TO app_user USING (
  app.is_active_user()
);

CREATE POLICY "competition_tasks_write_manager" ON public.competition_tasks FOR ALL TO app_user
  USING (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  )
  WITH CHECK (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  );

CREATE POLICY "competition_participants_select" ON public.competition_participants FOR SELECT TO app_user USING (
  app.is_active_user()
);

CREATE POLICY "competition_participants_insert_own" ON public.competition_participants FOR INSERT TO app_user
  WITH CHECK (
    app.is_active_user() AND user_id = app.current_user_id()
  );

CREATE POLICY "competition_participants_update_manager" ON public.competition_participants FOR UPDATE TO app_user
  USING (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  )
  WITH CHECK (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  );

-- Down Migration
DROP POLICY IF EXISTS "competition_participants_update_manager" ON public.competition_participants;
DROP POLICY IF EXISTS "competition_participants_insert_own" ON public.competition_participants;
DROP POLICY IF EXISTS "competition_participants_select" ON public.competition_participants;
DROP POLICY IF EXISTS "competition_tasks_write_manager" ON public.competition_tasks;
DROP POLICY IF EXISTS "competition_tasks_select" ON public.competition_tasks;
DROP POLICY IF EXISTS "competitions_write_manager" ON public.competitions;
DROP POLICY IF EXISTS "competitions_select" ON public.competitions;
DROP FUNCTION IF EXISTS public.admin_update_student_status(uuid, public.account_status, text);
DROP FUNCTION IF EXISTS public.admin_provision_student(text, text, text, uuid);
ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS fk_submissions_competition;
DROP TABLE IF EXISTS public.competition_participants;
DROP TABLE IF EXISTS public.competition_tasks;
DROP TABLE IF EXISTS public.competitions;
