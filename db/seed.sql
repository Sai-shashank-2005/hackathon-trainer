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
    (v_orient_task_id, v_orient_ver_id, 3, 'Locate Collaborative Engineering / GitHub in Domains', 'Preview the published GitHub domain track.', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- 2. All 8 Technical Domains (github published + 7 coming_soon)
  INSERT INTO public.domains (slug, title, description, status, is_onboarding, sort_order, published_at)
  VALUES (
    'github',
    'Collaborative Engineering / GitHub',
    'Master Git foundations, clean commits, feature branches, PR reviews, merge conflict resolution, and CI workflows.',
    'published', false, 1, now()
  )
  ON CONFLICT (slug) DO UPDATE SET status = 'published', title = EXCLUDED.title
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
  ON CONFLICT (slug) DO NOTHING;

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

  -- 5. Eight Tasks (T-1.1 .. T-4.2) + Versions + Steps
  -- T-1.1
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l1_id, 't-1-1-starter-repo', 'T-1.1: Initialize & Harden a Team Starter Repository', 'Create a clean repository with .gitignore, .env.example, and onboarding README.', 'github_task', 'manual', 'url_and_notes', 50, 0, false, 'beginner', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t11_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, hints_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t11_id, 1, E'Create a public GitHub repository with a clear README, comprehensive .gitignore, and .env.example (zero real secrets). Submit the GitHub URL and a brief summary.', E'- Practice repository hygiene.\n- Prevent accidental secret commits.', E'- Valid GitHub URL.\n- README includes setup steps.\n- .gitignore covers node_modules and .env.', E'Double-check `git log -p` to make sure no secret files were ever committed.', 50, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t11_ver;
  UPDATE public.tasks SET current_version_id = v_t11_ver WHERE id = v_t11_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t11_id, v_t11_ver, 1, 'Initialize repository and add .gitignore', true),
    (v_t11_id, v_t11_ver, 2, 'Add .env.example with placeholder variables only', true),
    (v_t11_id, v_t11_ver, 3, 'Write README.md with setup and run commands', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-1.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l1_id, 't-1-2-atomic-commits', 'T-1.2: Refactor Mixed Work into Atomic Conventional Commits', 'Split unrelated changes into clean, single-purpose Conventional Commits.', 'github_task', 'manual', 'url_and_notes', 60, 0, false, 'beginner', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t12_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t12_id, 1, E'Make at least 3 distinct atomic commits using Conventional Commit prefixes (`feat:`, `fix:`, `docs:`) in your repository and submit the repo/commit link.', E'- Separate unrelated edits with selective staging.', E'- At least 3 clean Conventional Commits visible in history.', 60, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t12_ver;
  UPDATE public.tasks SET current_version_id = v_t12_ver WHERE id = v_t12_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t12_id, v_t12_ver, 1, 'Stage logically distinct hunks with git add -p', true),
    (v_t12_id, v_t12_ver, 2, 'Commit with Conventional Commit prefixes', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-2.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l2_id, 't-2-1-feature-branch-pr', 'T-2.1: Feature Branch & Structured Pull Request Workflow', 'Open a well-structured Pull Request from a scoped feature branch.', 'github_task', 'manual', 'github_url', 75, 25, true, 'intermediate', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t21_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t21_id, 1, E'Create a `feat/...` branch, implement a small feature, and open a Pull Request with Summary, Testing, and Checklist sections. Submit the PR URL.', E'- Practice branch isolation and high-signal PR descriptions.', E'- PR targets main from a feature branch with verification notes.', 75, 25)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t21_ver;
  UPDATE public.tasks SET current_version_id = v_t21_ver WHERE id = v_t21_id;

  INSERT INTO public.task_steps (task_id, task_version_id, step_number, title, is_required) VALUES
    (v_t21_id, v_t21_ver, 1, 'Create feat/ branch from latest main', true),
    (v_t21_id, v_t21_ver, 2, 'Open PR with structured summary and verification steps', true)
  ON CONFLICT (task_version_id, step_number) DO NOTHING;

  -- T-2.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l2_id, 't-2-2-branch-sync', 'T-2.2: Branch Sync & Clean PR Update Under Parallel Changes', 'Sync a feature branch cleanly after main moves forward.', 'github_task', 'manual', 'url_and_notes', 80, 0, false, 'intermediate', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t22_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t22_id, 1, E'Simulate parallel work on `main`, sync your feature branch using `git fetch` + merge or rebase, and submit the PR URL explaining your sync strategy.', E'- Keep feature branches synced without losing commits.', E'- Feature branch includes latest main changes cleanly.', 80, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t22_ver;
  UPDATE public.tasks SET current_version_id = v_t22_ver WHERE id = v_t22_id;

  -- T-3.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l3_id, 't-3-1-merge-conflict', 'T-3.1: Resolve a Multi-File Merge Conflict Without Regressions', 'Resolve conflicting edits across two branches while preserving both features.', 'github_task', 'manual', 'url_and_notes', 100, 35, true, 'intermediate', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t31_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t31_id, 1, E'Create an intentional overlapping edit between two branches, resolve all conflict markers cleanly, verify tests/syntax, and submit the merged PR URL.', E'- Resolve conflicts accurately without dropping teammate changes.', E'- Zero leftover conflict markers and clean merged history.', 100, 35)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t31_ver;
  UPDATE public.tasks SET current_version_id = v_t31_ver WHERE id = v_t31_id;

  -- T-3.2
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l3_id, 't-3-2-code-review', 'T-3.2: Peer Code Review & Feedback Iteration Cycle', 'Conduct a constructive multi-axis code review and iterate on PR feedback.', 'github_task', 'manual', 'url_and_notes', 100, 0, false, 'intermediate', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t32_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t32_id, 1, E'Review a teammate PR (or annotated sample PR) with actionable comments on correctness, edge cases, and readability, then document the resolution.', E'- Practice constructive peer code review.', E'- Actionable review comments and verified follow-up commit.', 100, 0)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t32_ver;
  UPDATE public.tasks SET current_version_id = v_t32_ver WHERE id = v_t32_id;

  -- T-4.1 (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l4_id, 't-4-1-issues-ci', 'T-4.1: Issue Tracking, Kanban Board & PR CI Workflow', 'Set up GitHub Issues and a GitHub Actions CI check running on PRs.', 'github_task', 'manual', 'url_and_notes', 120, 40, true, 'advanced', 'published', 1, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t41_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t41_id, 1, E'Create structured GitHub Issues, add `.github/workflows/ci.yml` to verify lint/tests on pull requests, and submit a PR showing green CI.', E'- Automate quality gates before merge.', E'- Green CI workflow run linked to PR.', 120, 40)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
  RETURNING id INTO v_t41_ver;
  UPDATE public.tasks SET current_version_id = v_t41_ver WHERE id = v_t41_id;

  -- T-4.2 Final Challenge (First Blood eligible)
  INSERT INTO public.tasks (level_id, slug, title, summary, task_type, evaluation_mode, submission_format, xp_reward, first_blood_bonus_xp, is_first_blood_eligible, difficulty, status, sort_order, published_at)
  VALUES (v_l4_id, 't-4-2-final-hackathon-challenge', 'T-4.2: Final GitHub Hackathon Challenge', 'Execute a complete end-to-end team workflow from issue breakdown to CI-verified merge.', 'project', 'manual', 'url_and_notes', 250, 75, true, 'advanced', 'published', 2, now())
  ON CONFLICT (level_id, slug) DO UPDATE SET xp_reward = EXCLUDED.xp_reward
  RETURNING id INTO v_t42_id;

  INSERT INTO public.task_versions (task_id, version_number, instructions_md, objectives_md, completion_criteria_md, xp_reward, first_blood_bonus_xp)
  VALUES (v_t42_id, 1, E'Ship a complete mini-project repository demonstrating clean commits, linked issues, feature-branch PRs, code review iteration, and passing CI.', E'- Combine every Collaborative Engineering skill in a simulated sprint.', E'- Passing CI, clean git log, merged PRs, and demo README.', 250, 75)
  ON CONFLICT (task_id, version_number) DO UPDATE SET instructions_md = EXCLUDED.instructions_md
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
    ('github-master', 'GitHub Domain Master', 'Complete every task in Collaborative Engineering / GitHub.', 'mastery', 'domain_completed', '{}'::jsonb, 150, true)
  ON CONFLICT (slug) DO NOTHING;
END
$$;
