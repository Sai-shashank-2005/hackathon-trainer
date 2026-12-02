-- Up Migration
-- M3: Submissions, Immutable Reviews, XP Ledger, Atomic First Blood, Stats & Achievements

CREATE TYPE public.submission_status AS ENUM (
  'pending',
  'under_review',
  'approved',
  'rejected',
  'superseded'
);

CREATE TYPE public.xp_event_type AS ENUM (
  'task_completion',
  'first_blood_bonus',
  'competition_reward',
  'achievement_bonus',
  'admin_adjustment'
);

CREATE TABLE public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  task_version_id uuid NOT NULL REFERENCES public.task_versions(id) ON DELETE RESTRICT,
  competition_id uuid NULL,
  submission_format public.submission_format NOT NULL,
  github_url text,
  submission_text text,
  attachment_paths text[] NOT NULL DEFAULT '{}'::text[],
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.submission_status NOT NULL DEFAULT 'pending',
  attempt_number integer NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  idempotency_key text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  evaluated_at timestamptz,
  CONSTRAINT uq_submissions_user_idempotency UNIQUE (user_id, idempotency_key)
);

CREATE UNIQUE INDEX uq_submissions_one_pending_per_task
  ON public.submissions (user_id, task_id)
  WHERE status IN ('pending', 'under_review');

CREATE UNIQUE INDEX uq_submissions_one_approved_per_task
  ON public.submissions (user_id, task_id)
  WHERE status = 'approved';

CREATE INDEX idx_submissions_status_submitted ON public.submissions (status, submitted_at DESC);
CREATE INDEX idx_submissions_task_user ON public.submissions (task_id, user_id);

CREATE TABLE public.submission_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected', 'changes_requested')),
  feedback_md text NOT NULL,
  rubric_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_submission_reviews_sub ON public.submission_reviews (submission_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_immutable_row_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is immutable and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_submission_reviews_immutable
  BEFORE UPDATE OR DELETE ON public.submission_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_row_mutation();

CREATE TABLE public.xp_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Immutable historical references (no ON DELETE CASCADE/SET NULL so append-only trigger is never violated)
  user_id uuid NOT NULL,
  domain_id uuid,
  task_id uuid,
  submission_id uuid,
  competition_id uuid NULL,
  event_type public.xp_event_type NOT NULL,
  xp_delta integer NOT NULL CHECK (xp_delta <> 0),
  idempotency_key text NOT NULL UNIQUE,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_xp_ledger_user_created ON public.xp_ledger (user_id, created_at DESC);

CREATE TRIGGER trg_xp_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.xp_ledger
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_row_mutation();

CREATE TABLE public.challenge_winners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  win_type text NOT NULL DEFAULT 'first_blood',
  awarded_xp integer NOT NULL DEFAULT 0 CHECK (awarded_xp >= 0),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_challenge_winners_task_type UNIQUE (task_id, win_type)
);

CREATE TABLE public.user_stats (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_xp integer NOT NULL DEFAULT 0,
  weekly_xp integer NOT NULL DEFAULT 0,
  weekly_reset_at timestamptz NOT NULL DEFAULT now(),
  tasks_completed integer NOT NULL DEFAULT 0,
  first_blood_count integer NOT NULL DEFAULT 0,
  current_streak_days integer NOT NULL DEFAULT 0,
  longest_streak_days integer NOT NULL DEFAULT 0,
  last_active_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_stats_total_xp ON public.user_stats (total_xp DESC, updated_at ASC);
CREATE INDEX idx_user_stats_weekly_xp ON public.user_stats (weekly_xp DESC, updated_at ASC);

CREATE TABLE public.user_domain_stats (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  domain_xp integer NOT NULL DEFAULT 0,
  tasks_completed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, domain_id)
);

CREATE INDEX idx_user_domain_stats_leaderboard ON public.user_domain_stats (domain_id, domain_xp DESC);

CREATE TABLE public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  badge_icon_url text,
  category text NOT NULL DEFAULT 'milestone',
  rule_type text NOT NULL,
  rule_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  xp_bonus integer NOT NULL DEFAULT 0 CHECK (xp_bonus >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_achievements (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id uuid NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)
);

-- Backfill user_stats for existing profiles
INSERT INTO public.user_stats (user_id)
SELECT id FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- Extend provision_new_user to initialize user_stats too
CREATE OR REPLACE FUNCTION public.provision_new_user(
  p_user_id uuid,
  p_email text,
  p_full_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL,
  p_github_handle text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, github_handle, status)
  VALUES (
    p_user_id,
    COALESCE(p_email, ''),
    NULLIF(BTRIM(COALESCE(p_full_name, '')), ''),
    NULLIF(BTRIM(COALESCE(p_avatar_url, '')), ''),
    NULLIF(BTRIM(COALESCE(p_github_handle, '')), ''),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'student')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.user_stats (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;
END;
$$;

-- Atomic submission evaluation + idempotent XP + First Blood + achievements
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

    -- Base XP (idempotent)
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

    -- Atomic First Blood claim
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

    -- Update user_stats projection + streak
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

    -- Update user_domain_stats projection
    INSERT INTO public.user_domain_stats (user_id, domain_id, domain_xp, tasks_completed, updated_at)
    VALUES (v_sub.user_id, v_sub.domain_id, v_xp_awarded + v_fb_awarded, 1, now())
    ON CONFLICT (user_id, domain_id)
    DO UPDATE SET
      domain_xp = public.user_domain_stats.domain_xp + v_xp_awarded + v_fb_awarded,
      tasks_completed = public.user_domain_stats.tasks_completed + 1,
      updated_at = now();

    -- Evaluate achievements
    SELECT * INTO v_stats FROM public.user_stats WHERE user_id = v_sub.user_id;

    FOR v_ach IN
      SELECT * FROM public.achievements WHERE is_active = true
    LOOP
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
        FROM public.tasks t
        JOIN public.levels l ON l.id = t.level_id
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

REVOKE ALL ON FUNCTION public.evaluate_submission(uuid, uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_submission(uuid, uuid, text, text, jsonb) TO app_user;

-- Manual XP adjustment RPC (training_admin / super_admin only)
CREATE OR REPLACE FUNCTION public.adjust_user_xp(
  p_target_user_id uuid,
  p_domain_id uuid,
  p_xp_delta integer,
  p_reason text,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_ledger_id uuid;
  v_full_key text;
  v_existing_id uuid;
BEGIN
  IF NOT app.is_active_user() OR NOT (app.has_role('training_admin') OR app.has_role('super_admin')) THEN
    RAISE EXCEPTION 'FORBIDDEN: Only training_admin or super_admin may adjust XP';
  END IF;

  IF p_xp_delta = 0 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: xp_delta must be non-zero';
  END IF;

  v_full_key := 'admin_adj:' || p_idempotency_key;
  SELECT id INTO v_existing_id FROM public.xp_ledger WHERE idempotency_key = v_full_key;
  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object('ledger_id', v_existing_id, 'replayed', true);
  END IF;

  INSERT INTO public.xp_ledger (
    user_id, domain_id, event_type, xp_delta, idempotency_key, metadata, created_by
  ) VALUES (
    p_target_user_id, p_domain_id, 'admin_adjustment', p_xp_delta, v_full_key,
    jsonb_build_object('reason', p_reason), app.current_user_id()
  )
  RETURNING id INTO v_ledger_id;

  INSERT INTO public.user_stats (user_id) VALUES (p_target_user_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_stats
  SET total_xp = GREATEST(0, total_xp + p_xp_delta),
      weekly_xp = GREATEST(0, weekly_xp + p_xp_delta),
      updated_at = now()
  WHERE user_id = p_target_user_id;

  IF p_domain_id IS NOT NULL THEN
    INSERT INTO public.user_domain_stats (user_id, domain_id, domain_xp, updated_at)
    VALUES (p_target_user_id, p_domain_id, GREATEST(0, p_xp_delta), now())
    ON CONFLICT (user_id, domain_id)
    DO UPDATE SET
      domain_xp = GREATEST(0, public.user_domain_stats.domain_xp + p_xp_delta),
      updated_at = now();
  END IF;

  RETURN jsonb_build_object('ledger_id', v_ledger_id, 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_user_xp(uuid, uuid, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.adjust_user_xp(uuid, uuid, integer, text, text) TO app_user;

-- RLS & Least-Privilege Grants
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_winners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_domain_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.submissions, public.submission_reviews, public.xp_ledger,
  public.challenge_winners, public.user_stats, public.user_domain_stats,
  public.achievements, public.user_achievements FROM PUBLIC, app_user;

GRANT SELECT, INSERT ON public.submissions TO app_user;
GRANT SELECT ON public.submission_reviews, public.xp_ledger, public.challenge_winners,
  public.user_stats, public.user_domain_stats, public.achievements, public.user_achievements
  TO app_user;
GRANT INSERT, UPDATE ON public.achievements TO app_user;

CREATE POLICY "submissions_select" ON public.submissions FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    user_id = app.current_user_id()
    OR app.has_role('evaluator')
    OR app.has_role('training_admin')
    OR app.has_role('super_admin')
    OR app.manages_task_domain(task_id)
  )
);

CREATE POLICY "submissions_insert_own" ON public.submissions FOR INSERT TO app_user
  WITH CHECK (
    app.is_active_user()
    AND user_id = app.current_user_id()
    AND status = 'pending'
  );

CREATE POLICY "submission_reviews_select" ON public.submission_reviews FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    EXISTS (
      SELECT 1 FROM public.submissions s
      WHERE s.id = submission_id AND (
        s.user_id = app.current_user_id()
        OR app.has_role('evaluator')
        OR app.has_role('training_admin')
        OR app.has_role('super_admin')
        OR app.manages_task_domain(s.task_id)
      )
    )
  )
);

CREATE POLICY "xp_ledger_select" ON public.xp_ledger FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    user_id = app.current_user_id()
    OR app.has_role('training_admin')
    OR app.has_role('super_admin')
  )
);

CREATE POLICY "challenge_winners_select" ON public.challenge_winners FOR SELECT TO app_user USING (
  app.is_active_user()
);

CREATE POLICY "user_stats_select" ON public.user_stats FOR SELECT TO app_user USING (
  app.is_active_user()
);

CREATE POLICY "user_domain_stats_select" ON public.user_domain_stats FOR SELECT TO app_user USING (
  app.is_active_user()
);

CREATE POLICY "achievements_select" ON public.achievements FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    is_active = true OR app.has_role('training_admin') OR app.has_role('super_admin')
  )
);

CREATE POLICY "achievements_write_admin" ON public.achievements FOR ALL TO app_user
  USING (app.is_active_user() AND (app.has_role('training_admin') OR app.has_role('super_admin')))
  WITH CHECK (app.is_active_user() AND (app.has_role('training_admin') OR app.has_role('super_admin')));

CREATE POLICY "user_achievements_select" ON public.user_achievements FOR SELECT TO app_user USING (
  app.is_active_user()
);

-- Public display-only projection of active learners for leaderboards & First Blood (excludes email/status)
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT id, username, full_name, avatar_url, github_handle
FROM public.profiles
WHERE status = 'active';

REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO app_user;

-- Down Migration
DROP VIEW IF EXISTS public.public_profiles;
DROP POLICY IF EXISTS "user_achievements_select" ON public.user_achievements;
DROP POLICY IF EXISTS "achievements_write_admin" ON public.achievements;
DROP POLICY IF EXISTS "achievements_select" ON public.achievements;
DROP POLICY IF EXISTS "user_domain_stats_select" ON public.user_domain_stats;
DROP POLICY IF EXISTS "user_stats_select" ON public.user_stats;
DROP POLICY IF EXISTS "challenge_winners_select" ON public.challenge_winners;
DROP POLICY IF EXISTS "xp_ledger_select" ON public.xp_ledger;
DROP POLICY IF EXISTS "submission_reviews_select" ON public.submission_reviews;
DROP POLICY IF EXISTS "submissions_insert_own" ON public.submissions;
DROP POLICY IF EXISTS "submissions_select" ON public.submissions;
DROP FUNCTION IF EXISTS public.adjust_user_xp(uuid, uuid, integer, text, text);
DROP FUNCTION IF EXISTS public.evaluate_submission(uuid, uuid, text, text, jsonb);
DROP TABLE IF EXISTS public.user_achievements;
DROP TABLE IF EXISTS public.achievements;
DROP TABLE IF EXISTS public.user_domain_stats;
DROP TABLE IF EXISTS public.user_stats;
DROP TABLE IF EXISTS public.challenge_winners;
DROP TRIGGER IF EXISTS trg_xp_ledger_immutable ON public.xp_ledger;
DROP TABLE IF EXISTS public.xp_ledger;
DROP TRIGGER IF EXISTS trg_submission_reviews_immutable ON public.submission_reviews;
DROP TABLE IF EXISTS public.submission_reviews;
DROP FUNCTION IF EXISTS public.prevent_immutable_row_mutation();
DROP TABLE IF EXISTS public.submissions;
DROP TYPE IF EXISTS public.xp_event_type;
DROP TYPE IF EXISTS public.submission_status;
