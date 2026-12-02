# Collaborative Engineering / GitHub — Curriculum Overview

> **Domain Record**: `slug: github` | `title: Collaborative Engineering / GitHub` | `status: published`  
> **Target Audience**: Students preparing for team software engineering and 24–48 hour hackathons.  
> **Total Estimated Time**: ~5.5–7 hours across 4 levels (12 content cards, 8 practical tasks including the Final Challenge).

---

## 1. Curriculum Philosophy

1. **Practice over Memorization**: No tasks ask students to recite Git flags. Every task requires real repository artifacts (commits, branches, PRs, reviews, issues, CI runs).
2. **Hackathon-Ready Habits**: Emphasis on preventing lost work, avoiding secret leaks, resolving merge conflicts calmly, and coordinating parallel feature work.
3. **100% Data-Driven**: Every level, card, task, subtask, prerequisite, resource, and achievement maps directly to the Phase 2 database entities (`domains` -> `levels` -> `content_cards` & `tasks` -> `task_steps`).

## 2. Competency Matrix

| Competency Area | Covered In | Key Measurable Outcome |
| :--- | :--- | :--- |
| Git Mental Model & Repo Hygiene | Level 1 | Clean repo with `.gitignore`, `README.md`, zero secrets, atomic Conventional Commits |
| Branching & Pull Requests | Level 2 | Feature branches, safe `fetch`/`rebase`/`merge`, structured PRs linked to issues |
| Merge Conflict Resolution | Level 3 | Resolve multi-file conflicts cleanly without dropping teammate changes |
| Code Review & Iteration | Level 3 | Constructive line-level PR reviews + addressing reviewer feedback |
| Issues, Boards & GitHub Actions | Level 4 | Actionable issues, Kanban project board, passing PR CI workflow |
| End-to-End Hackathon Sprint | Level 4 (Final) | Simulated 2-person feature delivery combining all skills |

## 3. Admin Content Mapping (No Developer Intervention Required)

Administrators create and manage every piece of this curriculum in `/admin/domains`:

| Entity | Required Admin Fields | Publication & Versioning Rules |
| :--- | :--- | :--- |
| **Domain** (`domains`) | `slug`, `title`, `description`, `cover_image_url`, `status`, `sort_order` | Set `status = 'published'` for `github`; `coming_soon` for future domains |
| **Level** (`levels`) | `domain_id`, `level_number`, `slug`, `title`, `unlock_rule`, `min_domain_xp`, `status` | Level 1 uses `always_open`; Levels 2–4 use `previous_level_completed` |
| **Content Card** (`content_cards`) | `level_id`, `slug`, `title`, `summary`, `body_mdx`, `card_type`, `estimated_minutes`, `sort_order` | Publish independently of tasks; preview MDX before setting `published` |
| **Task** (`tasks` + `task_versions`) | `level_id`, `slug`, `title`, `task_type`, `evaluation_mode`, `submission_format`, `xp_reward`, `first_blood_bonus_xp`, `is_first_blood_eligible`, `difficulty`, `instructions_md`, `objectives_md`, `completion_criteria_md`, `hints_md` | Publishing creates/pins an immutable `task_versions` snapshot |
| **Subtasks** (`task_steps`) | `step_number`, `title`, `instructions_md`, `is_required` | Ordered checklist rendered in `/tasks/[taskId]` |
| **Prerequisites & Resources** | `task_prerequisites` (`required`/`recommended`), `task_resources` (`title`, `resource_type`, `url`) | Cycle check prevents circular task dependencies |

## 4. Future Expansion Compatibility

The same `domains` -> `levels` -> `content_cards` / `tasks` model supports all planned future domains without schema redesign:
- **Idea Research, Frontend, Backend, System Design, App Security, DevOps, AI/ML**: Simply new `domains` rows transitioned from `coming_soon` to `published`.
- **Quizzes & Coding Challenges**: Supported via `task_type = 'quiz' | 'code_challenge'` and structured `verification_config` JSONB.
- **Interactive Games & Timed Challenges**: Supported via `task_type = 'interactive_game' | 'timed_challenge'` and `competitions` (`competition_tasks`).
