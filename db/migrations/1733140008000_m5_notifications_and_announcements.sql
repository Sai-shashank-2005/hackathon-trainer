-- Up Migration
-- M5: Announcements, Notifications, PG LISTEN/NOTIFY Trigger & Worker Maintenance Functions

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body_md text NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('all', 'cohort', 'user')),
  target_cohort_id uuid REFERENCES public.cohorts(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);

CREATE INDEX idx_announcements_published_at ON public.announcements (published_at DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  action_url text,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread
  ON public.notifications (user_id, created_at DESC)
  WHERE is_read = false;

-- Emit PostgreSQL NOTIFY event for SSE subscribers whenever a notification row is inserted
CREATE OR REPLACE FUNCTION public.notify_on_notification_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_notify(
    'devquest_notifications',
    json_build_object(
      'user_id', NEW.user_id,
      'notification_id', NEW.id,
      'event_type', NEW.event_type,
      'title', NEW.title,
      'created_at', NEW.created_at
    )::text
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notifications_pg_notify
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_notification_insert();

-- Targeted announcement publisher + bulk set-based fan-out respecting notification_preferences
CREATE OR REPLACE FUNCTION public.publish_announcement(
  p_title text,
  p_body_md text,
  p_target_type text,
  p_target_cohort_id uuid DEFAULT NULL,
  p_target_user_id uuid DEFAULT NULL,
  p_priority text DEFAULT 'normal'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_ann_id uuid;
  v_count integer := 0;
  v_actor_role public.app_role;
BEGIN
  IF NOT app.is_active_user() OR NOT (
    app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: Insufficient permissions to publish announcements';
  END IF;

  INSERT INTO public.announcements (
    title, body_md, target_type, target_cohort_id, target_user_id, priority, published_by
  ) VALUES (
    p_title, p_body_md, p_target_type, p_target_cohort_id, p_target_user_id, p_priority, app.current_user_id()
  )
  RETURNING id INTO v_ann_id;

  INSERT INTO public.notifications (user_id, event_type, title, body, action_url, entity_type, entity_id)
  SELECT p.id, 'announcement', p_title, left(p_body_md, 240), '/notifications', 'announcement', v_ann_id
  FROM public.profiles p
  LEFT JOIN public.notification_preferences np ON np.user_id = p.id
  WHERE p.status = 'active'
    AND (
      p_priority = 'urgent'
      OR (COALESCE(np.in_app_enabled, true) AND COALESCE(np.announcements, true))
    )
    AND (
      p_target_type = 'all'
      OR (p_target_type = 'user' AND p.id = p_target_user_id)
      OR (p_target_type = 'cohort' AND EXISTS (
        SELECT 1 FROM public.cohort_members cm
        WHERE cm.cohort_id = p_target_cohort_id AND cm.user_id = p.id
      ))
    );

  GET DIAGNOSTICS v_count = ROW_COUNT;

  v_actor_role := CASE
    WHEN app.has_role('super_admin') THEN 'super_admin'::public.app_role
    WHEN app.has_role('training_admin') THEN 'training_admin'::public.app_role
    ELSE 'event_manager'::public.app_role
  END;

  PERFORM public.record_audit_log(
    v_actor_role,
    'announcement.published',
    'announcement',
    v_ann_id,
    NULL,
    jsonb_build_object('target_type', p_target_type, 'priority', p_priority, 'recipient_count', v_count),
    NULL
  );

  RETURN jsonb_build_object('announcement_id', v_ann_id, 'recipient_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.publish_announcement(text, text, text, uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_announcement(text, text, text, uuid, uuid, text) TO app_user;

-- Event notification helper for task publish & submission evaluation
CREATE OR REPLACE FUNCTION public.emit_student_notification(
  p_user_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_action_url text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_entity_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
DECLARE
  v_allowed boolean := true;
BEGIN
  SELECT CASE p_event_type
    WHEN 'submission_approved' THEN COALESCE(np.in_app_enabled, true) AND COALESCE(np.submission_reviewed, true)
    WHEN 'submission_rejected' THEN COALESCE(np.in_app_enabled, true) AND COALESCE(np.submission_reviewed, true)
    WHEN 'achievement_unlocked' THEN COALESCE(np.in_app_enabled, true) AND COALESCE(np.achievement_unlocked, true)
    WHEN 'task_published' THEN COALESCE(np.in_app_enabled, true) AND COALESCE(np.task_published, true)
    WHEN 'domain_published' THEN COALESCE(np.in_app_enabled, true) AND COALESCE(np.domain_published, true)
    ELSE COALESCE(np.in_app_enabled, true)
  END
  INTO v_allowed
  FROM public.notification_preferences np
  WHERE np.user_id = p_user_id;

  IF COALESCE(v_allowed, true) THEN
    INSERT INTO public.notifications (user_id, event_type, title, body, action_url, entity_type, entity_id)
    VALUES (p_user_id, p_event_type, p_title, p_body, p_action_url, p_entity_type, p_entity_id);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.emit_student_notification(uuid, text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.emit_student_notification(uuid, text, text, text, text, text, uuid) TO app_user;

-- Worker maintenance routines (executed by node-cron worker using app_migrator / worker connection)
CREATE OR REPLACE FUNCTION public.worker_reset_weekly_xp()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.user_stats
  SET weekly_xp = 0,
      weekly_reset_at = now(),
      updated_at = now()
  WHERE weekly_xp <> 0;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.worker_sync_competitions_and_alerts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_activated integer := 0;
  v_ended integer := 0;
  v_alerts integer := 0;
BEGIN
  UPDATE public.competitions
  SET status = 'active', updated_at = now()
  WHERE status = 'scheduled' AND starts_at <= now() AND ends_at > now();
  GET DIAGNOSTICS v_activated = ROW_COUNT;

  UPDATE public.competitions
  SET status = 'ended', updated_at = now()
  WHERE status = 'active' AND ends_at <= now();
  GET DIAGNOSTICS v_ended = ROW_COUNT;

  -- Deduplicated 24h ending-soon alert to enrolled participants
  INSERT INTO public.notifications (user_id, event_type, title, body, action_url, entity_type, entity_id)
  SELECT cp.user_id,
         'competition_ending_soon',
         c.title || ' ends within 24 hours',
         'Submit your remaining competition tasks before ' || to_char(c.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI UTC'),
         '/competitions/' || c.slug,
         'competition',
         c.id
  FROM public.competitions c
  JOIN public.competition_participants cp ON cp.competition_id = c.id
  JOIN public.profiles p ON p.id = cp.user_id AND p.status = 'active'
  LEFT JOIN public.notification_preferences np ON np.user_id = cp.user_id
  WHERE c.status = 'active'
    AND c.ends_at > now()
    AND c.ends_at <= now() + interval '24 hours'
    AND COALESCE(np.in_app_enabled, true)
    AND COALESCE(np.competition_updates, true)
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = cp.user_id
        AND n.event_type = 'competition_ending_soon'
        AND n.entity_id = c.id
    );

  GET DIAGNOSTICS v_alerts = ROW_COUNT;
  RETURN jsonb_build_object('activated', v_activated, 'ended', v_ended, 'alerts_sent', v_alerts);
END;
$$;

-- RLS & Grants
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.announcements TO app_user;
GRANT SELECT, UPDATE (is_read, read_at) ON public.notifications TO app_user;

CREATE POLICY "announcements_select_targeted" ON public.announcements FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    target_type = 'all'
    OR (target_type = 'user' AND target_user_id = app.current_user_id())
    OR (target_type = 'cohort' AND EXISTS (
      SELECT 1 FROM public.cohort_members cm
      WHERE cm.cohort_id = target_cohort_id AND cm.user_id = app.current_user_id()
    ))
    OR app.has_role('event_manager')
    OR app.has_role('training_admin')
    OR app.has_role('super_admin')
  )
);

CREATE POLICY "announcements_insert_staff" ON public.announcements FOR INSERT TO app_user
  WITH CHECK (
    app.is_active_user() AND (
      app.has_role('event_manager') OR app.has_role('training_admin') OR app.has_role('super_admin')
    )
  );

CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT TO app_user USING (
  app.is_active_user() AND user_id = app.current_user_id()
);

CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE TO app_user
  USING (app.is_active_user() AND user_id = app.current_user_id())
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());

-- Down Migration
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
DROP POLICY IF EXISTS "announcements_insert_staff" ON public.announcements;
DROP POLICY IF EXISTS "announcements_select_targeted" ON public.announcements;
DROP FUNCTION IF EXISTS public.worker_sync_competitions_and_alerts();
DROP FUNCTION IF EXISTS public.worker_reset_weekly_xp();
DROP FUNCTION IF EXISTS public.emit_student_notification(uuid, text, text, text, text, text, uuid);
DROP FUNCTION IF EXISTS public.publish_announcement(text, text, text, uuid, uuid, text);
DROP TRIGGER IF EXISTS trg_notifications_pg_notify ON public.notifications;
DROP FUNCTION IF EXISTS public.notify_on_notification_insert();
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.announcements;
