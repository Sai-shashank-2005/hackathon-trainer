-- DEVQUEST Curriculum Seed (Idempotent)
-- Seeds Orientation (is_onboarding = true), 8 technical domains (github published, 7 coming_soon),
-- 4 GitHub levels, 12 content cards, 8 GitHub tasks + versions + steps + prerequisites + resources.

DO $$
DECLARE
  v_orient_domain_id uuid;
  v_orient_level_id uuid;
  v_orient_task_id uuid;
  v_orient_ver_id uuid;

  v_gh_domain_id uuid;
  v_l1_id uuid;
  v_l2_id uuid;
  v_l3_id uuid;
  v_l4_id uuid;

  v_t11_id uuid; v_t11_ver uuid;
  v_t12_id uuid; v_t12_ver uuid;
  v_t21_id uuid; v_t21_ver uuid;
  v_t22_id uuid; v_t22_ver uuid;
  v_t31_id uuid; v_t31_ver uuid;
  v_t32_id uuid; v_t32_ver uuid;
  v_t41_id uuid; v_t41_ver uuid;
  v_t42_id uuid; v_t42_ver uuid;
BEGIN
  -- 1. DEVQUEST Orientation (is_onboarding = true)
  INSERT INTO public.domains (slug, title, description, status, is_onboarding, sort_order, published_at)
  VALUES (
    'devquest-orientation',
    'DEVQUEST Orientation',
    'Learn how DEVQUEST domains, levels, content cards, subtasks, XP, and First Blood work.',
    'published',
    true,
    0,
    now()
  )
  ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_orient_domain_id;

  INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
  VALUES (
    v_orient_domain_id, 1, 'orientation-basics', 'Welcome & Platform Tour',
    'Mandatory orientation walkthrough and your first 25 XP practice task.',
    'always_open', 0, 'published', 1
  )
  ON CONFLICT (domain_id, level_number) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_orient_level_id;

  INSERT INTO public.content_cards (level_id, slug, title, summary, body_mdx, card_type, estimated_minutes, status, sort_order, published_at)
  VALUES
    (
      v_orient_level_id, 'welcome-to-devquest', 'Welcome to DEVQUEST',
      'How domains, levels, cards, and practical tasks fit together.',
      E'# Welcome to DEVQUEST\n\nDEVQUEST is an engineering and hackathon training ground built around hands-on shipping.\n\n- **Domains** organize core engineering tracks.\n- **Levels** unlock progressively as you master each stage.\n- **Content Cards** explain key mental models.\n- **Tasks** verify practical execution and award XP.',
      'explanation', 2, 'published', 1, now()
    ),
    (
      v_orient_level_id, 'platform-mechanics', 'XP, First Blood & Leaderboards',
      'Understand base XP, First Blood bonuses, reviews, and weekly resets.',
      E'# Platform Mechanics\n\nEvery approved task grants **Base XP** once per task. Eligible tasks also reward **First Blood** to the very first approved submission.\n\n1. Complete subtasks in order.\n2. Submit repository links or evidence with clear notes.\n3. Watch your notification bell for mentor evaluation feedback.',
      'tutorial', 4, 'published', 2, now()
    )
  ON CONFLICT (level_id, slug) DO NOTHING;

  INSERT INTO public.tasks (
    level_id, slug, title, summary, task_type, evaluation_mode, submission_format,
    xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at
  )
  VALUES (
    v_orient_level_id, 'complete-devquest-setup', 'Complete Your DEVQUEST Setup',
    'Set up your profile, review notification settings, and share your hackathon goal.',
    'reading', 'auto', 'text',
    25, 0, false, 'beginner', 'published', 1, now()
  )
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_orient_task_id;

  INSERT INTO public.task_versions (
    task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md,
    verification_config, xp_reward, first_blood_bonus_xp
  )
  VALUES (
    v_orient_task_id, 1,
    E'Complete the three setup steps below, then submit a 1-2 sentence introduction describing what you want to build during this training cohort (minimum 20 characters).',
    E'- Configure your learner handle and GitHub username.\n- Verify notification preferences.\n- Write your cohort goal.',
    E'- All required subtasks checked.\n- Submission text has at least 20 characters.',
    E'Visit /profile in a second tab if you have not added your GitHub handle yet.',
    '{"min_text_length": 20, "require_all_steps": true}'::jsonb,
    25, 0
  )
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_orient_ver_id;

  UPDATE public.tasks SET current_version_id = v_orient_ver_id WHERE id = v_orient_task_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, instructions_md, is_required)
  VALUES
    (v_orient_task_id, v_orient_ver_id, 1, 'Set your username and GitHub handle on Profile', 'Open /profile and save your learner handle.', true),
    (v_orient_task_id, v_orient_ver_id, 2, 'Review notification preferences', 'Confirm in-app notifications are enabled.', true),
    (v_orient_task_id, v_orient_ver_id, 3, 'Locate Collaboration in Domains', 'Preview the unlocked Collaboration domain track.', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- 2. First Domain (Collaboration, published) + 7 Locked Domains (coming_soon)
  INSERT INTO public.domains (slug, title, description, status, is_onboarding, sort_order, published_at)
  VALUES (
    'github',
    'Collaboration',
    'Master Git foundations, clean commits, feature branches, PR reviews, merge conflict resolution, and CI workflows in hands-on terminal labs.',
    'published', false, 1, now()
  )
  ON CONFLICT (slug) DO UPDATE SET
    status = 'published',
    title = EXCLUDED.title,
    description = EXCLUDED.description
  RETURNING id INTO v_gh_domain_id;

  INSERT INTO public.domains (slug, title, description, status, is_onboarding, sort_order)
  VALUES
    ('idea-research', 'Idea Research & Product Thinking', 'Validate hackathon problem statements, user journeys, and MVP scope.', 'coming_soon', false, 2),
    ('frontend', 'Frontend Engineering', 'Accessible React & Next.js interfaces, state modeling, and responsive systems.', 'coming_soon', false, 3),
    ('backend', 'Backend Engineering', 'RESTful APIs, data modeling, PostgreSQL transactions, and reliability.', 'coming_soon', false, 4),
    ('system-design', 'System Design', 'Scaling bottlenecks, caching boundaries, queues, and architectural tradeoffs.', 'coming_soon', false, 5),
    ('app-security', 'Application Security', 'OWASP Top 10 defense, auth boundaries, RLS, and secret hygiene.', 'coming_soon', false, 6),
    ('deployment-devops', 'Deployment & DevOps', 'Containers, CI/CD pipelines, reverse proxies, and observability.', 'coming_soon', false, 7),
    ('ai-ml', 'AI & Machine Learning', 'Prompt engineering, RAG pipelines, evaluation harnesses, and safe tool use.', 'coming_soon', false, 8)
  ON CONFLICT (slug) DO UPDATE SET
    status = 'coming_soon',
    published_at = NULL;

  -- 3. Four Levels in GitHub Domain
  INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
  VALUES (v_gh_domain_id, 1, 'repo-foundations', 'Repository Foundations & Clean Commits', 'Establish Git fundamentals, secret hygiene, and atomic Conventional Commits.', 'always_open', 0, 'published', 1)
  ON CONFLICT (domain_id, level_number) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_l1_id;

  INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
  VALUES (v_gh_domain_id, 2, 'branching-and-prs', 'Branching Workflows & Pull Requests', 'Work off main safely with feature branches, clean syncs, and high-signal PRs.', 'previous_level_completed', 0, 'published', 2)
  ON CONFLICT (domain_id, level_number) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_l2_id;

  INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
  VALUES (v_gh_domain_id, 3, 'conflicts-and-reviews', 'Merge Conflict Resolution & Code Review', 'Resolve overlapping edits cleanly and deliver constructive PR reviews.', 'previous_level_completed', 0, 'published', 3)
  ON CONFLICT (domain_id, level_number) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_l3_id;

  INSERT INTO public.levels (domain_id, level_number, slug, title, description, unlock_rule, min_domain_xp, status, sort_order)
  VALUES (v_gh_domain_id, 4, 'team-ops-and-ci', 'Issues, Project Boards, CI & Hackathon Ops', 'Coordinate sprints with Issues, Projects, GitHub Actions, and a team simulation.', 'previous_level_completed', 0, 'published', 4)
  ON CONFLICT (domain_id, level_number) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_l4_id;

  -- 4. Twelve Content Cards (CC-1.1 .. CC-4.3)
  INSERT INTO public.content_cards (level_id, slug, title, summary, body_mdx, card_type, estimated_minutes, status, sort_order, published_at)
  VALUES
    (v_l1_id, 'cc-1-1-git-mental-model', 'CC-1.1: The Git Mental Model', 'Working Tree, Staging Area, Local Repo, and Remotes.', E'# The Three Git Areas\n\n- **Working Tree**: Files on disk you edit.\n- **Staging Area**: Snapshot crafted with `git add -p`.\n- **Repository**: Immutable commit DAG (`git commit`).\n\nAlways inspect `git status` and `git diff --staged` before committing.', 'explanation', 5, 'published', 1, now()),
    (v_l1_id, 'cc-1-2-repo-hygiene', 'CC-1.2: Repository Hygiene & Secret Protection', 'READMEs, .gitignore, and preventing leaked credentials.', E'# Repository Hygiene\n\nNever commit `.env`, API keys, or `node_modules/`. Provide `.env.example` with empty placeholders and a clear `README.md` setup guide so teammates run locally in under two minutes.', 'tutorial', 5, 'published', 2, now()),
    (v_l1_id, 'cc-1-3-conventional-commits', 'CC-1.3: Atomic Commits & Conventional Messages', 'Structure history with feat:, fix:, docs:, and chore:.', E'# Conventional Commits\n\nEach commit should do **one logical thing** and pass local checks:\n\n```text\nfeat(auth): enforce active profile check on session creation\nfix(rls): bind app.current_user_id with SET LOCAL\n```', 'reference', 4, 'published', 3, now()),

    (v_l2_id, 'cc-2-1-branching-strategies', 'CC-2.1: Branching Strategies for Teams', 'Keep main deployable with short-lived feature branches.', E'# Branching Off Main\n\nCreate focused branches from `main` (`feat/login-ui`, `fix/upload-mime`). Keep branches small so PR reviews stay fast and merge conflicts stay minimal.', 'explanation', 5, 'published', 1, now()),
    (v_l2_id, 'cc-2-2-syncing-branches', 'CC-2.2: Syncing Branches Safely', 'Comparing git fetch + merge vs git rebase.', E'# Syncing With Main\n\nRun `git fetch origin` before integrating changes. Prefer `git merge origin/main` or `git rebase origin/main` on unshared feature branches; never force-push `main`.', 'tutorial', 6, 'published', 2, now()),
    (v_l2_id, 'cc-2-3-high-signal-pr', 'CC-2.3: Anatomy of a High-Signal Pull Request', 'Context, scope, verification evidence, and linked issues.', E'# Writing High-Signal PRs\n\nA great PR answers:\n1. **Why** is this change needed?\n2. **What** changed at a high level?\n3. **How** was it verified (commands/tests/screenshots)?', 'reference', 4, 'published', 3, now()),

    (v_l3_id, 'cc-3-1-merge-conflicts', 'CC-3.1: Demystifying Merge Conflicts', 'Reading conflict markers and verifying combined edits.', E'# Resolving Conflicts\n\nWhen Git pauses with `<<<<<<<`, `=======`, `>>>>>>>`, read both sides carefully, preserve both intents, remove markers, run tests, then `git add` and finish the merge or rebase.', 'tutorial', 6, 'published', 1, now()),
    (v_l3_id, 'cc-3-2-code-review', 'CC-3.2: Constructive Code Reviews', 'Review correctness, edge cases, security, and clarity.', E'# Multi-Axis Code Review\n\nCheck boundary validation, error handling, authorization checks, and test coverage. Phrase feedback objectively around behavior and maintainability.', 'explanation', 5, 'published', 2, now()),
    (v_l3_id, 'cc-3-3-iterating-on-feedback', 'CC-3.3: Responding to Review Feedback', 'Turn review comments into clean follow-up commits.', E'# Iterating on PRs\n\nRespond to every review comment, push targeted follow-up fixes, re-run checks, and re-request review cleanly.', 'reference', 4, 'published', 3, now()),

    (v_l4_id, 'cc-4-1-issues-and-projects', 'CC-4.1: Issues, Labels & Kanban Boards', 'Break hackathon features into clear, assignable work items.', E'# Issues & Projects\n\nSplit epics into crisp issues with acceptance criteria and labels (`frontend`, `backend`, `bug`) so teammates never duplicate work.', 'explanation', 5, 'published', 1, now()),
    (v_l4_id, 'cc-4-2-github-actions-ci', 'CC-4.2: GitHub Actions PR Quality Gates', 'Automate lint, typecheck, tests, and builds on pull requests.', E'# Automated PR Gates\n\nConfigure `.github/workflows/ci.yml` on `pull_request` to run typecheck, lint, unit tests, and build before merge.', 'tutorial', 7, 'published', 2, now()),
    (v_l4_id, 'cc-4-3-hackathon-playbook', 'CC-4.3: Hackathon Collaboration Playbook', 'Roles, timeboxing, feature freeze, and demo readiness.', E'# Hackathon Playbook\n\nTimebox architecture early, freeze scope 2 hours before judging, verify production deployment, and keep `main` demo-ready at all times.', 'reference', 5, 'published', 3, now())
  ON CONFLICT (level_id, slug) DO NOTHING;

  -- 5. Eight Practical Terminal Tasks (T-1.1 .. T-4.2) + Versions + Steps
  -- T-1.1
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l1_id, 't-1-1-starter-repo', 'T-1.1: Initialize & Harden a Team Starter Repository', 'Initialize a Git repo, ignore .env secrets, add .env.example, and commit safely in the mini terminal.', 'github_task', 'auto', 'url_and_notes', 50, 0, false, 'beginner', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t11_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t11_id, 1, E'Use the mini terminal on the right to harden `starter-app` before sharing it with teammates.\n\n1. Initialize a Git repository (`git init`).\n2. Add `.env` and `node_modules/` to `.gitignore` (`echo ".env" >> .gitignore` and `echo "node_modules/" >> .gitignore`).\n3. Create `.env.example` with a placeholder variable (`echo "DATABASE_URL=REPLACE_ME" > .env.example`).\n4. Stage the safe files (`git add .`) and create your first commit (`git commit -m "chore: initialize starter repo"`).', E'- Initialize Git without committing secrets.\n- Create `.gitignore` and `.env.example`.\n- Commit safe starter files.', E'- All 4 terminal lab checks passed and verified.', E'Run `ls -la` to inspect existing files. Remember: `.env` must stay untracked!', '{"terminal_lab": "t-1-1-starter-repo"}'::jsonb, 50, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t11_ver;
  UPDATE public.tasks SET current_version_id = v_t11_ver WHERE id = v_t11_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t11_id, v_t11_ver, 1, 'Initialize repository with git init', true),
    (v_t11_id, v_t11_ver, 2, 'Add .env to .gitignore and create .env.example', true),
    (v_t11_id, v_t11_ver, 3, 'Stage safe files and make initial commit', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-1.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l1_id, 't-1-2-atomic-commits', 'T-1.2: Refactor Mixed Work into Atomic Conventional Commits', 'Split unrelated modified files into three clean Conventional Commits using the mini terminal.', 'github_task', 'auto', 'url_and_notes', 60, 0, false, 'beginner', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t12_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t12_id, 1, E'Your working tree in `collab-app` has three unrelated modified files: `login.ts`, `auth-fix.ts`, and `README.md`.\n\nSplit them into 3 atomic Conventional Commits in the mini terminal:\n1. Inspect status (`git status`).\n2. Stage & commit `login.ts` with a `feat:` message.\n3. Stage & commit `auth-fix.ts` with a `fix:` message.\n4. Stage & commit `README.md` with a `docs:` message.', E'- Separate unrelated edits into atomic commits.\n- Use `feat:`, `fix:`, and `docs:` prefixes.', E'- Working tree clean with 3 distinct Conventional Commits.', E'Example: `git add login.ts` then `git commit -m "feat: add login form"`.', '{"terminal_lab": "t-1-2-atomic-commits"}'::jsonb, 60, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t12_ver;
  UPDATE public.tasks SET current_version_id = v_t12_ver WHERE id = v_t12_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t12_id, v_t12_ver, 1, 'Stage and commit login.ts with feat: prefix', true),
    (v_t12_id, v_t12_ver, 2, 'Stage and commit auth-fix.ts with fix: prefix', true),
    (v_t12_id, v_t12_ver, 3, 'Stage and commit README.md with docs: prefix', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-2.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l2_id, 't-2-1-feature-branch-pr', 'T-2.1: Feature Branch & Structured Pull Request Workflow', 'Create a feat/ branch, commit a change, push it, and open a Pull Request in the terminal.', 'github_task', 'auto', 'github_url', 75, 25, true, 'intermediate', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t21_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t21_id, 1, E'Work off `main` safely in the terminal:\n\n1. Create and switch to a feature branch (`git checkout -b feat/user-badge`).\n2. Stage & commit the pending change in `badge.ts` (`git add badge.ts` then `git commit -m "feat: add user badge"`).\n3. Push your branch (`git push -u origin feat/user-badge`).\n4. Open a PR (`gh pr create --title "feat: add user badge" --body "Adds badge component and tests"`).', E'- Isolate feature work on a `feat/` branch.\n- Push and open a structured Pull Request.', E'- PR opened from a pushed `feat/` branch.', E'Both `git checkout -b feat/...` and `git switch -c feat/...` work.', '{"terminal_lab": "t-2-1-feature-branch-pr"}'::jsonb, 75, 25)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t21_ver;
  UPDATE public.tasks SET current_version_id = v_t21_ver WHERE id = v_t21_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t21_id, v_t21_ver, 1, 'Create feat/ branch from latest main', true),
    (v_t21_id, v_t21_ver, 2, 'Commit, push, and open PR with gh pr create', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-2.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l2_id, 't-2-2-branch-sync', 'T-2.2: Branch Sync & Clean PR Update Under Parallel Changes', 'Fetch upstream main changes and sync your feature branch cleanly in the terminal.', 'github_task', 'auto', 'url_and_notes', 80, 0, false, 'intermediate', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t22_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t22_id, 1, E'`origin/main` received new teammate commits while you were working on `feat/profile-card`.\n\n1. Fetch remote updates (`git fetch origin`).\n2. Sync your branch with `origin/main` (`git merge origin/main` or `git rebase origin/main`).\n3. Push the updated branch (`git push`).', E'- Fetch remote refs before integrating.\n- Keep feature branch synced with `origin/main`.', E'- Feature branch synced and pushed cleanly.', E'Run `git fetch origin`, then `git rebase origin/main` (or `git merge origin/main`), then `git push`.', '{"terminal_lab": "t-2-2-branch-sync"}'::jsonb, 80, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t22_ver;
  UPDATE public.tasks SET current_version_id = v_t22_ver WHERE id = v_t22_id;

  -- T-3.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l3_id, 't-3-1-merge-conflict', 'T-3.1: Resolve a Multi-File Merge Conflict Without Regressions', 'Inspect conflict markers in config.ts, resolve them cleanly, run tests, and complete the merge.', 'github_task', 'auto', 'url_and_notes', 100, 35, true, 'intermediate', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t31_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t31_id, 1, E'A merge is paused because `config.ts` has conflicting edits.\n\n1. Inspect conflict state (`git status` and `cat config.ts`).\n2. Resolve the conflict preserving both settings (`resolve config.ts`).\n3. Verify the test suite passes (`npm test`).\n4. Stage the resolved file (`git add config.ts`) and finish the merge (`git commit -m "chore: resolve config conflict"`).', E'- Inspect and eliminate conflict markers.\n- Run tests after resolving before committing.', E'- Zero conflict markers, tests pass, merge committed.', E'Use `cat config.ts` to view markers, then `resolve config.ts`, `npm test`, `git add config.ts`, and `git commit -m "chore: resolve config conflict"`.', '{"terminal_lab": "t-3-1-merge-conflict"}'::jsonb, 100, 35)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t31_ver;
  UPDATE public.tasks SET current_version_id = v_t31_ver WHERE id = v_t31_id;

  -- T-3.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l3_id, 't-3-2-code-review', 'T-3.2: Peer Code Review & Feedback Iteration Cycle', 'Inspect PR #14 diff, leave an actionable security review comment, and verify tests pass.', 'github_task', 'auto', 'url_and_notes', 100, 0, false, 'intermediate', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t32_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t32_id, 1, E'A teammate opened PR `#14` in `review-repo`.\n\n1. Inspect the PR diff (`gh pr diff 14`).\n2. Post a constructive review comment flagging the missing ownership check (`gh pr review 14 --comment -b "Add user_id ownership check before update"`).\n3. Run the verification test suite (`npm test`).', E'- Review diffs for authorization and edge cases.\n- Deliver actionable feedback and verify checks.', E'- PR diff inspected, review posted, tests verified.', E'Start with `gh pr diff 14`, then `gh pr review 14 --comment -b "Add ownership check"`, then `npm test`.', '{"terminal_lab": "t-3-2-code-review"}'::jsonb, 100, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t32_ver;
  UPDATE public.tasks SET current_version_id = v_t32_ver WHERE id = v_t32_id;

  -- T-4.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l4_id, 't-4-1-issues-ci', 'T-4.1: Issue Tracking, Kanban Board & PR CI Workflow', 'Create a tracked issue, add a GitHub Actions CI workflow, push it, and verify the CI run.', 'github_task', 'auto', 'url_and_notes', 120, 40, true, 'advanced', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t41_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t41_id, 1, E'Automate PR quality gates in `ops-repo`:\n\n1. Create an issue (`gh issue create --title "Add PR CI quality gate"`).\n2. Create `.github/workflows/ci.yml` (`mkdir -p .github/workflows` then `echo "on: pull_request" > .github/workflows/ci.yml`).\n3. Commit and push (`git add .github/workflows/ci.yml`, `git commit -m "ci: add PR quality gate"`, `git push`).\n4. Check CI workflow status (`gh run list`).', E'- Track work in Issues before implementing.\n- Automate PR checks with GitHub Actions.', E'- Issue created, CI workflow pushed, green run verified.', E'Use `mkdir -p .github/workflows` before creating `ci.yml`.', '{"terminal_lab": "t-4-1-issues-ci"}'::jsonb, 120, 40)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t41_ver;
  UPDATE public.tasks SET current_version_id = v_t41_ver WHERE id = v_t41_id;

  -- T-4.2 Final Challenge (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l4_id, 't-4-2-final-hackathon-challenge', 'T-4.2: Final GitHub Hackathon Challenge', 'Execute a complete end-to-end team workflow from feature branch to tested PR in the terminal.', 'project', 'auto', 'url_and_notes', 250, 75, true, 'advanced', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    evaluation_mode = EXCLUDED.evaluation_mode,
    xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t42_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, verification_config, xp_reward, first_blood_bonus_xp)
  VALUES (v_t42_id, 1, E'Ship the final sprint deliverable in `hackathon-mvp`:\n\n1. Create a feature branch (`git checkout -b feat/mvp-ship`).\n2. Run the test suite (`npm test`).\n3. Stage & commit your deliverable (`git add .` then `git commit -m "feat: ship mvp deliverable"`).\n4. Push and open the final Pull Request (`git push -u origin feat/mvp-ship` then `gh pr create --title "feat: ship mvp" --body "Verified with tests"`).', E'- Combine branching, testing, Conventional Commits, and PR delivery.', E'- Tested feature branch pushed with an open PR.', E'Follow: `git checkout -b feat/mvp-ship` -> `npm test` -> `git add .` -> `git commit -m "feat: ship mvp"` -> `git push -u origin feat/mvp-ship` -> `gh pr create --title "feat: ship mvp"`.', '{"terminal_lab": "t-4-2-final-hackathon-challenge"}'::jsonb, 250, 75)
  ON CONFLICT (task_id, version_number) DO UPDATE SET
    instructions_md = EXCLUDED.instructions_md,
    objectives_md = EXCLUDED.objectives_md,
    completion_criteria_md = EXCLUDED.completion_criteria_md,
    hints_md = EXCLUDED.hints_md,
    verification_config = EXCLUDED.verification_config
  RETURNING id INTO v_t42_ver;
  UPDATE public.tasks SET current_version_id = v_t42_ver WHERE id = v_t42_id;

  -- Task Prerequisites & Resources
  INSERT INTO public.task_prerequisites (task_id, prerequisite_task_id, prerequisite_type)
  VALUES
    (v_t12_id, v_t11_id, 'recommended'),
    (v_t42_id, v_t41_id, 'required')
  ON CONFLICT (task_id, prerequisite_task_id) DO NOTHING;

  INSERT INTO public.task_resources (task_id, title, resource_type, url, sort_order)
  SELECT v_t11_id, 'Pro Git Book — Git Basics', 'doc', 'https://git-scm.com/book/en/v2/Git-Basics-Getting-a-Git-Repository', 1
  WHERE NOT EXISTS (SELECT 1 FROM public.task_resources WHERE task_id = v_t11_id);

  INSERT INTO public.task_resources (task_id, title, resource_type, url, sort_order)
  SELECT v_t41_id, 'GitHub Actions Documentation', 'doc', 'https://docs.github.com/en/actions', 1
  WHERE NOT EXISTS (SELECT 1 FROM public.task_resources WHERE task_id = v_t41_id);

  -- Starter Gamification Achievements
  INSERT INTO public.achievements (slug, title, description, category, rule_type, rule_config, xp_bonus, is_active)
  VALUES
    ('first-step', 'First Step Shipped', 'Complete your very first DEVQUEST task.', 'milestone', 'tasks_completed_count', '{"count": 1}'::jsonb, 15, true),
    ('momentum-builder', 'Momentum Builder', 'Complete 5 DEVQUEST tasks.', 'milestone', 'tasks_completed_count', '{"count": 5}'::jsonb, 50, true),
    ('first-blood-hunter', 'First Blood Hunter', 'Claim First Blood on an eligible engineering task.', 'speed', 'first_blood_count', '{"count": 1}'::jsonb, 40, true),
    ('github-master', 'Collaboration Domain Master', 'Complete every task in Collaboration.', 'mastery', 'domain_completed', '{}'::jsonb, 150, true)
  ON CONFLICT (slug) DO NOTHING;
END
$$;
