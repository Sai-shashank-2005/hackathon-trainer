# DEVQUEST — Complete Page Inventory

Every route maps to [PRODUCT_SPECIFICATION.md](../PRODUCT_SPECIFICATION.md), [API_ENDPOINT_CATALOGUE.md](../API_ENDPOINT_CATALOGUE.md), and [ADMIN_ARCHITECTURE.md](../ADMIN_ARCHITECTURE.md).

## 1. Public & Auth Routes

| Screen & Route | Roles | Purpose & Sections | Data Required | Actions & Destinations | Loading / Empty / Error States | Responsive |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Login** `/login` | Public | Email/Password + GitHub OAuth sign-in | Auth config | Sign in -> `/dashboard` (or `/onboarding`); Forgot -> `/forgot-password` | Button spinner; inline auth error banner | Single centered card on mobile; split panel on `lg+` |
| **Register / Invite** `/register`, `/invite` | Public | Sign up or activate CSV invite | Invite token | Submit -> `/onboarding` | Spinner; expired-link resend CTA | Same as `/login` |
| **Password Recovery** `/forgot-password` | Public | Request/complete password reset | Email | Send reset -> `/login` | Confirmation toast; rate-limit `429` notice | Centered card |
| **Account Status** `/account-status` | Suspended/Deactivated | Explain suspension/deactivation | `profiles.status` | Sign out -> `/login` | Static fallback if session revoked | Centered alert card |

## 2. Student Platform Routes

| Screen & Route | Roles | Purpose & Sections | Data & Components | Actions & Destinations | Loading / Empty / Error States | Responsive |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Onboarding** `/onboarding` | `student` (pre-onboard) | 4-step tour + Practice Task (`25 XP`) | `domains (is_onboarding)`, `tasks`; Stepper, TaskChecklist | Complete task -> `/domains/github` | Step skeleton; inline validation error | Full-width stepper on mobile; centered `max-w-3xl` on desktop |
| **Dashboard** `/dashboard` | Any active | KPI strip, Next Task hero, Active Missions, Leaderboard preview, Announcements | `/api/v1/me`, `/me/progress`, `/leaderboards/weekly`; KPI cards, ProgressBar, XPBadge | Resume task -> `/tasks/[id]`; View all -> `/domains`, `/leaderboard` | 3-card + list skeletons; "Start GitHub Level 1" empty CTA; retry banner | 1-col stack on mobile; 8/4 grid on `lg+` |
| **Domain Catalogue** `/domains` | Any active | Browse `published` & `coming_soon` domains | `GET /api/v1/domains`, `/me/progress`; DomainCard | Open published domain -> `/domains/[slug]` | 6-card skeleton grid; empty filter state | 1-col mobile, 2-col `md`, 3-col `xl` |
| **Domain Detail** `/domains/[slug]` | Any active | Domain hero, Level accordion, Content Cards & Tasks | `GET /api/v1/domains/{slug}`; LevelAccordion, ContentCardRow, TaskCard | Read card -> Card Reader; Open task -> `/tasks/[id]` | Level skeletons; locked level requirement banner; `404` domain | Accordion full-width across breakpoints |
| **Content Card Reader** `/domains/[slug]/cards/[cardSlug]` | Any active | Focused MDX tutorial, code blocks, resources, `Mark as Read` | `content_cards` + `user_content_card_reads`; CodeBlock, Callout | Mark read -> `POST /content-cards/{id}/read`; Next/Prev | Prose skeleton; `404` card | `max-w-[68ch]` centered; sticky bottom nav on mobile |
| **Task Workspace** `/tasks/[taskId]` | Any active | Instructions, subtasks, hints, resources, submission & feedback | `GET /api/v1/tasks/{taskId}`, `GET /tasks/{id}/submissions`; SubtaskChecklist, SubmissionForm | Toggle step; Sign upload; Submit (`Idempotency-Key`) | 2-col skeleton; locked-prerequisite banner; deadline/duplicate error | Tabs (`Instructions` / `Submit`) on mobile; 7/5 split on `lg+` |
| **Leaderboard** `/leaderboard` | Any active | Global, Weekly, Domain tabs + Cohort filter + pinned self rank | `GET /api/v1/leaderboards/*`; DataTable, XPBadge | Switch tab/cohort/domain; View profile | Table row skeletons; empty cohort message | Compact 3-col card list on mobile; full table on `md+` |
| **Competitions** `/competitions` | Any active | Active, scheduled, and past competitions | `GET /api/v1/competitions`; CompetitionCard | Open -> `/competitions/[slug]` | Card skeletons; "No active competitions" empty state | 1-col mobile, 2-col `lg+` |
| **Competition Detail** `/competitions/[slug]` | Any active | Rules, countdown, linked tasks, live standings | `GET /api/v1/competitions/{slug}`; DataTable | `POST /competitions/{id}/join`; Open task | Detail skeleton; ended-competition banner | Stacked on mobile; 7/5 split on `lg+` |
| **Notifications** `/notifications` | Any active | Unread/All feed + Announcements | `GET /api/v1/notifications`; Toast/Feed | Mark read / Mark all read; Deep link to task | List skeletons; "All caught up" empty state | Full-width feed |
| **Profile & Settings** `/profile` | Any active | Bio, GitHub handle, Achievements, XP Ledger, Notification prefs | `/api/v1/me`, `/me/xp-ledger`, `/achievements`; Tabs, AchievementCard | `PATCH /api/v1/me`, `PATCH /me/notification-preferences` | Tab skeletons; empty ledger state | Vertical tabs/accordion on mobile; horizontal tabs on `md+` |

## 3. Admin Control Center Routes

| Screen & Route | Allowed Roles | Purpose & Key Sections | Data & Actions | Loading / Empty / Error States | Responsive |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin Overview** `/admin` | `training_admin`, `super_admin` | KPIs, domain engagement, pending queue count, recent activity | `GET /api/v1/admin/analytics/overview` | KPI skeletons; retry banner | 2x2 KPI mobile; 4-col `xl` |
| **Students & Cohorts** `/admin/students`, `/admin/cohorts` | `training_admin`, `super_admin` | Searchable student table, CSV import modal, status drawer, cohort manager | `/api/v1/admin/students*`, `/cohorts*` | Table skeleton; "No matching students"; CSV row error table | Mobile card rows; desktop DataTable + drawer |
| **Domains & Content** `/admin/domains`, `/admin/domains/[id]` | `domain_manager` (scoped), `training_admin`, `super_admin` | Domain list, create/edit/publish, level builder, MDX card editor | `/api/v1/admin/domains*`, `/levels*`, `/content-cards*` | Skeleton; "No domains" CTA; `403` for unassigned domain | Stacked editor/preview on mobile; split view on `lg+` |
| **Task Builder** `/admin/tasks`, `/admin/tasks/[id]` | `domain_manager` (scoped), `training_admin`, `super_admin` | Task stepper, subtask builder, prerequisites, versioned publish | `/api/v1/admin/tasks*` | Form skeleton; cycle-detection error alert | Single-col stepper on mobile; tabbed workbench on `lg+` |
| **Submission Queue** `/admin/submissions` | `evaluator`, `domain_manager` (scoped), `training_admin`, `super_admin` | Filterable queue + side-by-side evidence & rubric review | `GET /api/v1/admin/submissions`, `POST .../review` | Queue skeleton; "Inbox zero" empty state; `409 ALREADY_REVIEWED` | Master-detail push on mobile; 4/8 split on `lg+` |
| **Gamification Admin** `/admin/gamification` | `training_admin`, `super_admin` | XP ledger audit, First Blood winners, Achievements CRUD, manual XP modal | `/api/v1/admin/gamification/*`, `/achievements` | Table skeleton; empty filter state | Scrollable table + modal |
| **Competitions Admin** `/admin/competitions` | `event_manager`, `training_admin`, `super_admin` | Create/schedule competitions, link tasks, publish results | `/api/v1/admin/competitions*` | List skeleton; empty state | Card/table responsive |
| **Announcements** `/admin/announcements` | `event_manager`, `training_admin`, `super_admin` | Targeted composer (`all`/`cohort`/`user`) + sent history | `POST /api/v1/admin/announcements` | History skeleton; validation error | Split composer/history on `lg+` |
| **Roles & Audit Logs** `/admin/settings`, `/admin/audit-logs` | `training_admin` (read audit), `super_admin` (full) | Role matrix (`user_roles`), domain managers, immutable audit log diff drawer | `PUT /admin/users/{id}/roles`, `GET /admin/audit-logs` | Table skeleton; `403` on privileged role escalation | Responsive table + JSON diff modal |
