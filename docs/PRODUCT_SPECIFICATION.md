# DEVQUEST — Product Specification

> **Phase**: Architecture & Specification (no application code or database migrations in this phase).  
> **Target Scale**: Initial cohort of 100–200 students, extensible to multiple cohorts and domains without core redesign.

## 1. Product Vision

**DEVQUEST** is a gamified software engineering and hackathon training platform. Students progress through structured learning domains, study concept-focused content cards, complete practical multi-step tasks and challenges, earn XP and First Blood bonuses, unlock achievements, and compete on global, weekly, and competition leaderboards.

### Dual-Interface Model
1. **Student Platform** (`/`, `/domains`, `/tasks`, `/leaderboard`, `/competitions`, `/profile`, `/notifications`): Focused on learning, hands-on execution, submissions, feedback, and progression.
2. **Admin Control Center** (`/admin/*`): First-class operational console for student/cohort management, dynamic domain/level/content/task authoring, submission review, gamification auditing, competition management, announcements, and RBAC administration.

## 2. Initial Release Strategy (Data-Driven Domains)

All domains are stored dynamically in PostgreSQL (`domains` table). **GitHub is content, never hardcoded application logic.**

| Slug | Title | Initial Status | Notes |
| :--- | :--- | :--- | :--- |
| `github` | Collaborative Engineering / GitHub | `published` | Fully populated MVP domain (levels, content cards, tasks, steps, prerequisites, resources, XP, verification rules) |
| `idea-research` | Idea Research & Product Thinking | `coming_soon` | Visible in catalogue with "Coming Soon" badge; non-interactive |
| `frontend` | Frontend Engineering | `coming_soon` | Visible in catalogue |
| `backend` | Backend Engineering | `coming_soon` | Visible in catalogue |
| `system-design` | System Design | `coming_soon` | Visible in catalogue |
| `app-security` | Application Security | `coming_soon` | Visible in catalogue |
| `devops` | Deployment & DevOps | `coming_soon` | Visible in catalogue |
| `ai-ml` | AI & Machine Learning | `coming_soon` | Visible in catalogue |

Future domains, levels, content cards, quizzes, interactive games, and competitions are created entirely through the Admin Control Center.

## 3. Learning Content Hierarchy

```text
Domain ──▶ Level ──▶ Content Cards (teach)
                 └──▶ Tasks (assess) ──▶ Task Steps / Subtasks
                                     ├──▶ Prerequisites (DAG)
                                     ├──▶ Resources
                                     └──▶ Immutable Task Versions
```

- **Content Cards** (`content_cards`): Explanations, tutorials, code examples, videos, and external references. Students can mark them as read for personal progress tracking; they do not award XP directly unless paired with a task.
- **Tasks** (`tasks`): Practical assessments with objectives, instructions, hints, XP rewards, optional First Blood eligibility, availability windows/deadlines, and normalized subtasks (`task_steps`).
- **Extensible Task Types**: `reading`, `quiz`, `github_task`, `code_challenge`, `project`, `interactive_game`, `timed_challenge`.
  - MVP implements `reading`, `quiz`, `github_task`, and `project` cleanly. `interactive_game` and `timed_challenge` are supported by the schema/API enum and `verification_config` JSONB without building a game engine in MVP.

## 4. Student Platform Capabilities

- **Authentication & Onboarding**: Email/password and GitHub OAuth via Better Auth (PostgreSQL `auth.*`); invited/CSV-imported students activate via time-limited invite/reset link.
- **Student Dashboard**: Current active domain, next recommended task, XP summary, weekly rank, active streak, recent feedback, and unread notifications.
- **Domain Catalogue & Details**: Browse `published` and `coming_soon` domains; inspect levels, completion percentage, and domain XP.
- **Level & Task Progression**: Level unlocking (`always_open`, `previous_level_completed`, or `min_domain_xp`) and task prerequisites (`required` vs `recommended`).
- **Task Workspace**: Instructions, objectives, interactive subtask checklist (`step_completions`), hints, resources, submission form (GitHub URL, text, file attachment, quiz answers), and submission/review history.
- **Gamification & Leaderboards**: Total XP, Domain XP, Global Leaderboard, Weekly Leaderboard, First Blood badges, Achievements, and XP transaction history.
- **Competitions**: View scheduled/active competitions, join, submit competition-linked tasks, and view competition standings.
- **Notifications & Announcements**: In-app notification bell with unread count, cohort/global announcements, and per-category notification preferences.
- **Profile & Settings**: Display name, avatar, GitHub handle, bio, cohort badge, and notification preferences.

## 5. Non-Functional & Scope Boundaries

- **MVP Scope**: Single modular monolith (Next.js App Router + Supabase), 100–200 concurrent-ready students, no microservices, no Kafka, no Redis, no game engine in MVP.
- **Cross-Document References**:
  - Student & Admin journeys: [USER_FLOWS.md](./USER_FLOWS.md)
  - Admin capabilities & RBAC: [ADMIN_ARCHITECTURE.md](./ADMIN_ARCHITECTURE.md)
  - System & module boundaries: [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
  - Database schema: [DATABASE_DESIGN.md](./DATABASE_DESIGN.md)
  - API contracts: [API_ARCHITECTURE.md](./API_ARCHITECTURE.md) & [openapi.yaml](./openapi.yaml)
