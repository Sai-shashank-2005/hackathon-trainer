-- Up Migration
-- Password changes are atomic with revocation and audit, and never expose auth tables.
CREATE FUNCTION public.admin_set_student_password(p_student_id uuid, p_hash text, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, app, pg_temp AS $$
DECLARE v_status public.account_status;
BEGIN
  IF NOT app.is_active_user() OR NOT (app.has_role('training_admin') OR app.has_role('super_admin')) THEN
    RAISE EXCEPTION 'FORBIDDEN: Administrator access required';
  END IF;
  IF p_student_id = app.current_user_id() OR EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = p_student_id AND role <> 'student'
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: This action only changes student passwords';
  END IF;
  IF length(p_reason) NOT BETWEEN 3 AND 500 OR p_hash !~ '^[a-f0-9]{32}:[a-f0-9]{128}$' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Invalid password hash or reason';
  END IF;
  SELECT status INTO v_status FROM public.profiles WHERE id = p_student_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND: Student not found'; END IF;
  IF v_status NOT IN ('active', 'invited') THEN
    RAISE EXCEPTION 'FORBIDDEN: Activate the account before changing its password';
  END IF;
  INSERT INTO auth.accounts (account_id, provider_id, user_id, password)
  VALUES (p_student_id::text, 'credential', p_student_id, p_hash)
  ON CONFLICT (provider_id, account_id) DO UPDATE SET password = EXCLUDED.password, updated_at = now();
  DELETE FROM auth.sessions WHERE user_id = p_student_id;
  DELETE FROM auth.verifications WHERE value = p_student_id::text AND identifier LIKE 'reset-password:%';
  UPDATE public.profiles SET status = 'active' WHERE id = p_student_id AND status = 'invited';
  PERFORM public.record_audit_log(
    CASE WHEN app.has_role('super_admin') THEN 'super_admin'::public.app_role ELSE 'training_admin'::public.app_role END,
    'student.password_changed', 'profile', p_student_id, NULL,
    jsonb_build_object('sessions_revoked', true, 'reason', p_reason), NULL);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_student_password(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_student_password(uuid, text, text) TO app_user;

CREATE TABLE public.service_heartbeats (
  service text NOT NULL,
  instance text NOT NULL,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (service, instance)
);
ALTER TABLE public.service_heartbeats ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.worker_heartbeat(p_service text, p_instance text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO public.service_heartbeats(service, instance) VALUES (p_service, p_instance)
  ON CONFLICT (service, instance) DO UPDATE SET seen_at = now();
  DELETE FROM public.service_heartbeats WHERE seen_at < now() - interval '1 day';
$$;
CREATE FUNCTION public.service_readiness()
RETURNS TABLE(service text, healthy boolean) LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT service, max(seen_at) > now() - interval '90 seconds' FROM public.service_heartbeats GROUP BY service;
$$;
REVOKE ALL ON FUNCTION public.worker_heartbeat(text, text), public.service_readiness() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.service_readiness() TO app_user;

-- Durable outbox: transactionally enqueued, bounded retry, leased across replicas.
CREATE TABLE public.email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL,
  body text NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_outbox_pending ON public.email_outbox(available_at) WHERE sent_at IS NULL AND attempts < 8;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.enqueue_account_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'invited' THEN
    INSERT INTO public.email_outbox(user_id, subject, body, dedupe_key)
    VALUES (NEW.id, 'Your DEVQUEST invitation', 'Your training account is ready. Contact your training administrator to receive your initial password, then sign in to begin orientation.', 'invite:' || NEW.id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_invitation_email AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.enqueue_account_email();
CREATE FUNCTION public.enqueue_announcement_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.event_type = 'announcement' THEN
    INSERT INTO public.email_outbox(user_id, subject, body, dedupe_key)
    VALUES (NEW.user_id, NEW.title, NEW.body, 'notification:' || NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notifications_email AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.enqueue_announcement_email();
REVOKE ALL ON FUNCTION public.enqueue_account_email(), public.enqueue_announcement_email() FROM PUBLIC;
CREATE FUNCTION public.claim_emails(p_limit integer)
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
CREATE FUNCTION public.finish_email(p_id uuid, p_lease uuid, p_sent boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE public.email_outbox SET sent_at = CASE WHEN p_sent THEN now() ELSE NULL END,
    available_at = now() + interval '1 minute' * power(2, attempts), lease_token = NULL
  WHERE id = p_id AND lease_token = p_lease;
  DELETE FROM public.email_outbox WHERE sent_at < now() - interval '30 days';
$$;
REVOKE ALL ON FUNCTION public.claim_emails(integer), public.finish_email(uuid, uuid, boolean) FROM PUBLIC;

-- Single weekly cycle even if multiple schedulers start or a process restarts.
CREATE TABLE public.worker_cycles (job text PRIMARY KEY, cycle timestamptz NOT NULL);
ALTER TABLE public.worker_cycles ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.worker_maintenance() RETURNS void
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
REVOKE ALL ON FUNCTION public.worker_maintenance(), public.worker_reset_weekly_xp(), public.worker_sync_competitions_and_alerts() FROM PUBLIC;
-- Role creation is an operator responsibility; migration also runs in existing test environments.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'worker_service') THEN
    GRANT USAGE ON SCHEMA public TO worker_service;
    GRANT EXECUTE ON FUNCTION public.worker_heartbeat(text, text), public.worker_maintenance(), public.claim_emails(integer), public.finish_email(uuid, uuid, boolean) TO worker_service;
  END IF;
END $$;

-- Shared fixed-window API limiter. Keys are hashes, never raw IP/email.
CREATE TABLE public.api_rate_limits (key text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.consume_rate_limit(p_key text, p_max integer, p_window integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_count integer;
BEGIN
  INSERT INTO public.api_rate_limits VALUES(p_key, 1, now() + make_interval(secs => p_window))
  ON CONFLICT(key) DO UPDATE SET
    count = CASE WHEN api_rate_limits.expires_at <= now() THEN 1 ELSE api_rate_limits.count + 1 END,
    expires_at = CASE WHEN api_rate_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE api_rate_limits.expires_at END
  RETURNING count INTO v_count;
  DELETE FROM public.api_rate_limits WHERE expires_at < now() - interval '1 hour';
  RETURN v_count <= p_max;
END $$;
REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO app_user;

-- Down Migration
DROP FUNCTION public.consume_rate_limit(text, integer, integer);
DROP TABLE public.api_rate_limits;
DROP FUNCTION public.worker_maintenance();
DROP TABLE public.worker_cycles;
DROP FUNCTION public.finish_email(uuid, uuid, boolean);
DROP FUNCTION public.claim_emails(integer);
DROP TRIGGER notifications_email ON public.notifications;
DROP TRIGGER profiles_invitation_email ON public.profiles;
DROP FUNCTION public.enqueue_announcement_email();
DROP FUNCTION public.enqueue_account_email();
DROP TABLE public.email_outbox;
DROP FUNCTION public.service_readiness();
DROP FUNCTION public.worker_heartbeat(text, text);
DROP TABLE public.service_heartbeats;
DROP FUNCTION public.admin_set_student_password(uuid, text, text);
