-- Up Migration
ALTER TABLE public.notification_preferences ADD COLUMN email_digest boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.enqueue_announcement_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_day text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
BEGIN
  IF NEW.event_type = 'announcement' AND EXISTS (
    SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND email_digest AND announcements
  ) THEN
    INSERT INTO public.email_outbox(user_id, subject, body, dedupe_key, available_at)
    VALUES(NEW.user_id, 'DEVQUEST announcement digest', NEW.title || E'\n' || NEW.body,
      'digest:' || NEW.user_id || ':' || v_day,
      (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day') AT TIME ZONE 'UTC')
    ON CONFLICT(dedupe_key) DO UPDATE SET body=left(email_outbox.body || E'\n\n' || EXCLUDED.body, 20000);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.claim_emails(p_limit integer)
RETURNS TABLE(id uuid, recipient text, subject text, body text, lease_token uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH candidates AS (
    SELECT e.id FROM public.email_outbox e JOIN public.profiles p ON p.id = e.user_id
    LEFT JOIN public.notification_preferences np ON np.user_id=p.id
    WHERE e.sent_at IS NULL AND e.attempts < 8 AND e.available_at <= now()
      AND p.status IN ('active', 'invited')
      AND (e.dedupe_key LIKE 'invite:%' OR (COALESCE(np.email_digest,false) AND COALESCE(np.announcements,false)))
    ORDER BY e.available_at LIMIT LEAST(GREATEST(p_limit, 1), 20) FOR UPDATE OF e SKIP LOCKED
  ), claimed AS (
    UPDATE public.email_outbox e SET attempts = attempts + 1,
      available_at = now() + interval '5 minutes', lease_token = gen_random_uuid()
    FROM candidates c WHERE e.id = c.id RETURNING e.*
  ) SELECT c.id, p.email, c.subject, c.body, c.lease_token FROM claimed c JOIN public.profiles p ON p.id = c.user_id;
$$;

CREATE OR REPLACE FUNCTION public.worker_maintenance() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_week timestamptz := date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
BEGIN
  IF NOT pg_try_advisory_xact_lock(817204) THEN RETURN; END IF;
  INSERT INTO public.worker_cycles(job, cycle) VALUES ('weekly_xp', v_week)
  ON CONFLICT (job) DO UPDATE SET cycle = EXCLUDED.cycle WHERE worker_cycles.cycle < EXCLUDED.cycle;
  IF FOUND THEN
    -- Lock first, then use a fresh statement snapshot. Awards that completed while
    -- waiting are included; awards blocked behind these locks increment afterwards.
    PERFORM 1 FROM public.user_stats ORDER BY user_id FOR UPDATE;
    UPDATE public.user_stats s SET weekly_xp = GREATEST(0, COALESCE((
      SELECT sum(xp_delta)::integer FROM public.xp_ledger WHERE user_id=s.user_id AND created_at >= v_week
    ),0)), weekly_reset_at=now(), updated_at=now();
  END IF;
  PERFORM public.worker_sync_competitions_and_alerts();
  DELETE FROM public.email_outbox WHERE created_at < now() - interval '30 days';
END $$;

-- Down Migration
CREATE OR REPLACE FUNCTION public.enqueue_announcement_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.event_type = 'announcement' THEN
    INSERT INTO public.email_outbox(user_id, subject, body, dedupe_key)
    VALUES (NEW.user_id, NEW.title, NEW.body, 'notification:' || NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.claim_emails(p_limit integer)
RETURNS TABLE(id uuid, recipient text, subject text, body text, lease_token uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH candidates AS (
    SELECT e.id FROM public.email_outbox e JOIN public.profiles p ON p.id = e.user_id
    WHERE e.sent_at IS NULL AND e.attempts < 8 AND e.available_at <= now()
      AND p.status IN ('active', 'invited')
    ORDER BY e.available_at LIMIT LEAST(GREATEST(p_limit, 1), 20) FOR UPDATE OF e SKIP LOCKED
  ), claimed AS (
    UPDATE public.email_outbox e SET attempts = attempts + 1,
      available_at = now() + interval '5 minutes', lease_token = gen_random_uuid()
    FROM candidates c WHERE e.id = c.id RETURNING e.*
  ) SELECT c.id, p.email, c.subject, c.body, c.lease_token FROM claimed c JOIN public.profiles p ON p.id = c.user_id;
$$;
CREATE OR REPLACE FUNCTION public.worker_maintenance() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_week timestamptz := date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
BEGIN
  IF NOT pg_try_advisory_xact_lock(817204) THEN RETURN; END IF;
  INSERT INTO public.worker_cycles(job, cycle) VALUES ('weekly_xp', v_week)
  ON CONFLICT (job) DO UPDATE SET cycle = EXCLUDED.cycle WHERE worker_cycles.cycle < EXCLUDED.cycle;
  IF FOUND THEN
    UPDATE public.user_stats SET weekly_xp = 0, weekly_reset_at = now(), updated_at = now()
    WHERE weekly_reset_at IS NULL OR weekly_reset_at < v_week;
  END IF;
  PERFORM public.worker_sync_competitions_and_alerts();
END $$;
ALTER TABLE public.notification_preferences DROP COLUMN email_digest;
