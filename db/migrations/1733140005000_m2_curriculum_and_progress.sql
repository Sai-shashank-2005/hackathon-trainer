-- Up Migration
-- M2: Curriculum Hierarchy (Domains, Levels, Content Cards, Tasks, Versions, Steps, Prerequisites, Resources)
--     + Student Progress Tracking + Domain Manager Scoping + Cycle-Safe Prerequisites

CREATE TYPE public.publish_status AS ENUM ('draft', 'published', 'coming_soon', 'archived');
CREATE TYPE public.level_unlock_rule AS ENUM ('always_open', 'previous_level_completed', 'min_xp');
CREATE TYPE public.task_type AS ENUM (
  'reading',
  'quiz',
  'github_task',
  'code_challenge',
  'project',
  'interactive_game',
  'timed_challenge'
);
CREATE TYPE public.evaluation_mode AS ENUM ('auto', 'manual', 'hybrid');
CREATE TYPE public.submission_format AS ENUM (
  'none',
  'github_url',
  'file_upload',
  'text',
  'quiz_answers',
  'url_and_notes'
);

CREATE TABLE public.domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  cover_image_url text,
  status public.publish_status NOT NULL DEFAULT 'draft',
  is_onboarding boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_domains_status_sort ON public.domains (status, sort_order);

CREATE TRIGGER trg_domains_updated_at
  BEFORE UPDATE ON public.domains
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.domain_managers (
  domain_id uuid NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (domain_id, user_id)
);

CREATE INDEX idx_domain_managers_user_id ON public.domain_managers (user_id);

CREATE TABLE public.levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id uuid NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  level_number integer NOT NULL CHECK (level_number >= 1),
  slug text NOT NULL,
  title text NOT NULL,
  description text,
  unlock_rule public.level_unlock_rule NOT NULL DEFAULT 'always_open',
  min_domain_xp integer NOT NULL DEFAULT 0 CHECK (min_domain_xp >= 0),
  status public.publish_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_levels_domain_number UNIQUE (domain_id, level_number),
  CONSTRAINT uq_levels_domain_slug UNIQUE (domain_id, slug)
);

CREATE INDEX idx_levels_domain_status ON public.levels (domain_id, status, level_number);

CREATE TRIGGER trg_levels_updated_at
  BEFORE UPDATE ON public.levels
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.content_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES public.levels(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  summary text,
  body_mdx text NOT NULL,
  card_type text NOT NULL CHECK (card_type IN ('explanation', 'tutorial', 'reference', 'video', 'code_example')),
  media_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  external_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_minutes integer NOT NULL DEFAULT 5 CHECK (estimated_minutes >= 1),
  status public.publish_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_content_cards_level_slug UNIQUE (level_id, slug)
);

CREATE INDEX idx_content_cards_level_status ON public.content_cards (level_id, status, sort_order);

CREATE TRIGGER trg_content_cards_updated_at
  BEFORE UPDATE ON public.content_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_content_card_reads (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES public.content_cards(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, card_id)
);

CREATE INDEX idx_user_content_card_reads_card ON public.user_content_card_reads (card_id);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES public.levels(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  summary text,
  task_type public.task_type NOT NULL,
  evaluation_mode public.evaluation_mode NOT NULL DEFAULT 'manual',
  submission_format public.submission_format NOT NULL DEFAULT 'github_url',
  xp_reward integer NOT NULL DEFAULT 0 CHECK (xp_reward >= 0),
  first_blood_bonus_xp integer NOT NULL DEFAULT 0 CHECK (first_blood_bonus_xp >= 0),
  is_first_blood_eligible boolean NOT NULL DEFAULT false,
  difficulty text NOT NULL DEFAULT 'beginner',
  available_from timestamptz,
  deadline_at timestamptz,
  current_version_id uuid,
  status public.publish_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tasks_level_slug UNIQUE (level_id, slug),
  CONSTRAINT chk_tasks_window CHECK (deadline_at IS NULL OR available_from IS NULL OR deadline_at > available_from)
);

CREATE INDEX idx_tasks_level_status ON public.tasks (level_id, status, sort_order);

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.task_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  instructions_md text NOT NULL,
  objectives_md text,
  completion_criteria_md text,
  hints_md text,
  verification_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  xp_reward integer NOT NULL DEFAULT 0 CHECK (xp_reward >= 0),
  first_blood_bonus_xp integer NOT NULL DEFAULT 0 CHECK (first_blood_bonus_xp >= 0),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_task_versions_number UNIQUE (task_id, version_number)
);

ALTER TABLE public.tasks
  ADD CONSTRAINT fk_tasks_current_version
  FOREIGN KEY (current_version_id) REFERENCES public.task_versions(id) ON DELETE SET NULL;

CREATE TABLE public.task_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  task_version_id uuid NOT NULL REFERENCES public.task_versions(id) ON DELETE CASCADE,
  step_number integer NOT NULL CHECK (step_number >= 1),
  title text NOT NULL,
  instructions_md text,
  is_required boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_task_steps_version_num UNIQUE (task_version_id, step_number)
);

CREATE INDEX idx_task_steps_task_version ON public.task_steps (task_version_id, step_number);

CREATE TABLE public.task_prerequisites (
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  prerequisite_task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  prerequisite_type text NOT NULL DEFAULT 'required' CHECK (prerequisite_type IN ('required', 'recommended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, prerequisite_task_id),
  CONSTRAINT chk_task_prereq_not_self CHECK (task_id <> prerequisite_task_id)
);

CREATE OR REPLACE FUNCTION public.prevent_task_prerequisite_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_has_cycle boolean;
BEGIN
  WITH RECURSIVE graph AS (
    SELECT NEW.prerequisite_task_id AS node
    UNION
    SELECT tp.prerequisite_task_id
    FROM public.task_prerequisites tp
    JOIN graph g ON tp.task_id = g.node
  )
  SELECT EXISTS (SELECT 1 FROM graph WHERE node = NEW.task_id) INTO v_has_cycle;

  IF v_has_cycle THEN
    RAISE EXCEPTION 'Cyclic task prerequisite detected for task %', NEW.task_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_task_prerequisite_cycle
  BEFORE INSERT OR UPDATE ON public.task_prerequisites
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_task_prerequisite_cycle();

CREATE TABLE public.task_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  title text NOT NULL,
  resource_type text NOT NULL CHECK (resource_type IN ('doc', 'video', 'repo', 'article', 'tool')),
  url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_task_resources_task ON public.task_resources (task_id, sort_order);

CREATE TABLE public.user_task_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'submitted', 'changes_requested', 'completed')),
  started_at timestamptz,
  completed_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_task_progress UNIQUE (user_id, task_id)
);

CREATE INDEX idx_user_task_progress_user_status ON public.user_task_progress (user_id, status);

CREATE TABLE public.step_completions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_step_id uuid NOT NULL REFERENCES public.task_steps(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, task_step_id)
);

CREATE INDEX idx_step_completions_step ON public.step_completions (task_step_id);

-- Security-definer domain manager helpers
CREATE OR REPLACE FUNCTION app.manages_domain(p_domain_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT app.is_active_user() AND (
    app.has_role('super_admin')
    OR app.has_role('training_admin')
    OR EXISTS (
      SELECT 1
      FROM public.domain_managers dm
      WHERE dm.domain_id = p_domain_id
        AND dm.user_id = app.current_user_id()
    )
  );
$$;

CREATE OR REPLACE FUNCTION app.manages_level_domain(p_level_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.levels l
    WHERE l.id = p_level_id
      AND app.manages_domain(l.domain_id)
  );
$$;

CREATE OR REPLACE FUNCTION app.manages_task_domain(p_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tasks t
    JOIN public.levels l ON l.id = t.level_id
    WHERE t.id = p_task_id
      AND app.manages_domain(l.domain_id)
  );
$$;

REVOKE ALL ON FUNCTION app.manages_domain(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.manages_level_domain(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.manages_task_domain(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.manages_domain(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION app.manages_level_domain(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION app.manages_task_domain(uuid) TO app_user;

-- Enable RLS & Grants
ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_content_card_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_prerequisites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_task_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.step_completions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.domains, public.domain_managers, public.levels, public.content_cards,
  public.user_content_card_reads, public.tasks, public.task_versions, public.task_steps,
  public.task_prerequisites, public.task_resources, public.user_task_progress, public.step_completions
  TO app_user;

-- Policies: domains
CREATE POLICY "domains_select" ON public.domains FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    status IN ('published', 'coming_soon')
    OR app.manages_domain(id)
  )
);
CREATE POLICY "domains_insert_admin" ON public.domains FOR INSERT TO app_user WITH CHECK (
  app.is_active_user() AND (app.has_role('training_admin') OR app.has_role('super_admin'))
);
CREATE POLICY "domains_update_manager" ON public.domains FOR UPDATE TO app_user
  USING (app.manages_domain(id))
  WITH CHECK (app.manages_domain(id));

-- Policies: domain_managers
CREATE POLICY "domain_managers_select" ON public.domain_managers FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    user_id = app.current_user_id()
    OR app.has_role('training_admin')
    OR app.has_role('super_admin')
  )
);
CREATE POLICY "domain_managers_write_admin" ON public.domain_managers FOR ALL TO app_user
  USING (app.is_active_user() AND (app.has_role('training_admin') OR app.has_role('super_admin')))
  WITH CHECK (app.is_active_user() AND (app.has_role('training_admin') OR app.has_role('super_admin')));

-- Policies: levels
CREATE POLICY "levels_select" ON public.levels FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    (status = 'published' AND EXISTS (
      SELECT 1 FROM public.domains d WHERE d.id = domain_id AND d.status = 'published'
    ))
    OR app.manages_domain(domain_id)
  )
);
CREATE POLICY "levels_write_manager" ON public.levels FOR ALL TO app_user
  USING (app.manages_domain(domain_id))
  WITH CHECK (app.manages_domain(domain_id));

-- Policies: content_cards
CREATE POLICY "content_cards_select" ON public.content_cards FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    (status = 'published' AND EXISTS (
      SELECT 1 FROM public.levels l
      JOIN public.domains d ON d.id = l.domain_id
      WHERE l.id = level_id AND l.status = 'published' AND d.status = 'published'
    ))
    OR app.manages_level_domain(level_id)
  )
);
CREATE POLICY "content_cards_write_manager" ON public.content_cards FOR ALL TO app_user
  USING (app.manages_level_domain(level_id))
  WITH CHECK (app.manages_level_domain(level_id));

-- Policies: user_content_card_reads
CREATE POLICY "card_reads_own" ON public.user_content_card_reads FOR ALL TO app_user
  USING (app.is_active_user() AND user_id = app.current_user_id())
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());

-- Policies: tasks
CREATE POLICY "tasks_select" ON public.tasks FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    (status = 'published' AND EXISTS (
      SELECT 1 FROM public.levels l
      JOIN public.domains d ON d.id = l.domain_id
      WHERE l.id = level_id AND l.status = 'published' AND d.status = 'published'
    ))
    OR app.manages_level_domain(level_id)
  )
);
CREATE POLICY "tasks_write_manager" ON public.tasks FOR ALL TO app_user
  USING (app.manages_level_domain(level_id))
  WITH CHECK (app.manages_level_domain(level_id));

-- Policies: task_versions, task_steps, task_prerequisites, task_resources
CREATE POLICY "task_versions_select" ON public.task_versions FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    EXISTS (
      SELECT 1 FROM public.tasks t
      JOIN public.levels l ON l.id = t.level_id
      JOIN public.domains d ON d.id = l.domain_id
      WHERE t.id = task_id AND t.status = 'published' AND l.status = 'published' AND d.status = 'published'
    )
    OR app.manages_task_domain(task_id)
  )
);
CREATE POLICY "task_versions_write_manager" ON public.task_versions FOR ALL TO app_user
  USING (app.manages_task_domain(task_id))
  WITH CHECK (app.manages_task_domain(task_id));

CREATE POLICY "task_steps_select" ON public.task_steps FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    EXISTS (
      SELECT 1 FROM public.tasks t
      JOIN public.levels l ON l.id = t.level_id
      JOIN public.domains d ON d.id = l.domain_id
      WHERE t.id = task_id AND t.status = 'published' AND l.status = 'published' AND d.status = 'published'
    )
    OR app.manages_task_domain(task_id)
  )
);
CREATE POLICY "task_steps_write_manager" ON public.task_steps FOR ALL TO app_user
  USING (app.manages_task_domain(task_id))
  WITH CHECK (app.manages_task_domain(task_id));

CREATE POLICY "task_prereq_select" ON public.task_prerequisites FOR SELECT TO app_user USING (
  app.is_active_user()
);
CREATE POLICY "task_prereq_write_manager" ON public.task_prerequisites FOR ALL TO app_user
  USING (app.manages_task_domain(task_id))
  WITH CHECK (app.manages_task_domain(task_id));

CREATE POLICY "task_resources_select" ON public.task_resources FOR SELECT TO app_user USING (
  app.is_active_user()
);
CREATE POLICY "task_resources_write_manager" ON public.task_resources FOR ALL TO app_user
  USING (app.manages_task_domain(task_id))
  WITH CHECK (app.manages_task_domain(task_id));

-- Policies: user_task_progress & step_completions
CREATE POLICY "task_progress_select" ON public.user_task_progress FOR SELECT TO app_user USING (
  app.is_active_user() AND (
    user_id = app.current_user_id()
    OR app.has_role('evaluator')
    OR app.manages_task_domain(task_id)
  )
);
CREATE POLICY "task_progress_write_own" ON public.user_task_progress FOR INSERT TO app_user
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());
CREATE POLICY "task_progress_update_own" ON public.user_task_progress FOR UPDATE TO app_user
  USING (app.is_active_user() AND user_id = app.current_user_id())
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());

CREATE POLICY "step_completions_own" ON public.step_completions FOR ALL TO app_user
  USING (app.is_active_user() AND user_id = app.current_user_id())
  WITH CHECK (app.is_active_user() AND user_id = app.current_user_id());

-- Down Migration
DROP POLICY IF EXISTS "step_completions_own" ON public.step_completions;
DROP POLICY IF EXISTS "task_progress_update_own" ON public.user_task_progress;
DROP POLICY IF EXISTS "task_progress_write_own" ON public.user_task_progress;
DROP POLICY IF EXISTS "task_progress_select" ON public.user_task_progress;
DROP POLICY IF EXISTS "task_resources_write_manager" ON public.task_resources;
DROP POLICY IF EXISTS "task_resources_select" ON public.task_resources;
DROP POLICY IF EXISTS "task_prereq_write_manager" ON public.task_prerequisites;
DROP POLICY IF EXISTS "task_prereq_select" ON public.task_prerequisites;
DROP POLICY IF EXISTS "task_steps_write_manager" ON public.task_steps;
DROP POLICY IF EXISTS "task_steps_select" ON public.task_steps;
DROP POLICY IF EXISTS "task_versions_write_manager" ON public.task_versions;
DROP POLICY IF EXISTS "task_versions_select" ON public.task_versions;
DROP POLICY IF EXISTS "tasks_write_manager" ON public.tasks;
DROP POLICY IF EXISTS "tasks_select" ON public.tasks;
DROP POLICY IF EXISTS "card_reads_own" ON public.user_content_card_reads;
DROP POLICY IF EXISTS "content_cards_write_manager" ON public.content_cards;
DROP POLICY IF EXISTS "content_cards_select" ON public.content_cards;
DROP POLICY IF EXISTS "levels_write_manager" ON public.levels;
DROP POLICY IF EXISTS "levels_select" ON public.levels;
DROP POLICY IF EXISTS "domain_managers_write_admin" ON public.domain_managers;
DROP POLICY IF EXISTS "domain_managers_select" ON public.domain_managers;
DROP POLICY IF EXISTS "domains_update_manager" ON public.domains;
DROP POLICY IF EXISTS "domains_insert_admin" ON public.domains;
DROP POLICY IF EXISTS "domains_select" ON public.domains;
DROP FUNCTION IF EXISTS app.manages_task_domain(uuid);
DROP FUNCTION IF EXISTS app.manages_level_domain(uuid);
DROP FUNCTION IF EXISTS app.manages_domain(uuid);
DROP TABLE IF EXISTS public.step_completions;
DROP TABLE IF EXISTS public.user_task_progress;
DROP TABLE IF EXISTS public.task_resources;
DROP TRIGGER IF EXISTS trg_prevent_task_prerequisite_cycle ON public.task_prerequisites;
DROP FUNCTION IF EXISTS public.prevent_task_prerequisite_cycle();
DROP TABLE IF EXISTS public.task_prerequisites;
DROP TABLE IF EXISTS public.task_steps;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS fk_tasks_current_version;
DROP TABLE IF EXISTS public.task_versions;
DROP TABLE IF EXISTS public.tasks;
DROP TABLE IF EXISTS public.user_content_card_reads;
DROP TABLE IF EXISTS public.content_cards;
DROP TABLE IF EXISTS public.levels;
DROP TABLE IF EXISTS public.domain_managers;
DROP TABLE IF EXISTS public.domains;
DROP TYPE IF EXISTS public.submission_format;
DROP TYPE IF EXISTS public.evaluation_mode;
DROP TYPE IF EXISTS public.task_type;
DROP TYPE IF EXISTS public.level_unlock_rule;
DROP TYPE IF EXISTS public.publish_status;
