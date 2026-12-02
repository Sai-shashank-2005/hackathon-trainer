# DEVQUEST — Supabase & Application Security Architecture

## 1. Authentication & Session Model

- **Student & Admin Auth**: Unified Supabase Auth (`auth.users`) with Email/Password and GitHub OAuth. Invited/CSV-imported students receive secure Supabase invite links.
- **Server-Side Verification**: All Next.js Server Components and `/api/v1` handlers resolve identity exclusively via `supabase.auth.getUser()`.
- **Active Account Enforcement**: PostgreSQL helper `public.is_active_user()` verifies `auth.uid()` exists in `profiles` with `status = 'active'`. Suspended or deactivated accounts are rejected at both Next.js middleware and RLS.

## 2. RLS Authorization Helpers

```sql
CREATE OR REPLACE FUNCTION public.has_role(p_role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.manages_domain(p_domain_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role('super_admin')
      OR public.has_role('training_admin')
      OR EXISTS (
        SELECT 1 FROM public.domain_managers
        WHERE domain_id = p_domain_id AND user_id = auth.uid()
      );
$$;
```

## 3. Row-Level Security (RLS) Policy Matrix

Legend: `Own` = `user_id = auth.uid()`, `Pub` = `status = 'published'` (or `'coming_soon'` for `domains`), `DM` = `manages_domain(domain_id)`, `Eval` = `evaluator`, `Event` = `event_manager`, `Train` = `training_admin`, `Super` = `super_admin`.

| Entity | Student | Evaluator | Domain Manager | Event Manager | Training Admin | Super Admin |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `profiles` | **R**: Own + public leaderboard fields · **U**: Own (non-status fields) | Same as Student | Same as Student | Same as Student | **R/U**: All students | **R/U**: All |
| `user_roles` | **R**: Own | **R**: Own | **R**: Own | **R**: Own | **R**: All · **C/D**: non-super roles | **CRUD**: All |
| `cohorts`, `cohort_members` | **R**: Own cohorts | **R**: Own | **R**: Own | **R**: All | **CRUD**: All | **CRUD**: All |
| `domains`, `levels`, `content_cards` | **R**: Pub | **R**: Pub | **R/C/U**: `DM` | **R**: Pub | **CRUD**: All | **CRUD**: All |
| `domain_managers` | **None** | **None** | **R**: Own | **None** | **CRUD**: All | **CRUD**: All |
| `tasks`, `task_versions`, `task_steps`, `task_resources`, `task_prerequisites` | **R**: Pub | **R**: Pub | **R/C/U**: `DM` | **R**: Pub | **CRUD**: All | **CRUD**: All |
| `user_task_progress`, `step_completions`, `user_content_card_reads` | **R/C/U**: Own | **R**: Review-scoped | **R**: `DM` | — | **R**: All | **R**: All |
| `submissions` | **R/C**: Own (no `U`/`D` after submit) | **R**: Queue | **R**: `DM` | — | **R**: All | **R**: All |
| `submission_reviews` | **R**: Own submission's reviews | **R/C**: Via `evaluate_submission()` RPC | **R/C**: `DM` via RPC | — | **R/C**: Via RPC | **R/C**: Via RPC |
| `xp_ledger`, `challenge_winners`, `user_stats`, `user_domain_stats` | **R**: Own (plus public leaderboard stats) · **No C/U/D** | **R**: Public stats | **R**: `DM` stats | **R**: Public stats | **R**: All · **C**: `xp_ledger` via RPC only | **R**: All · **C**: via RPC only |
| `achievements` | **R**: Active | **R**: Active | **R**: Active | **R**: Active | **CRUD**: All | **CRUD**: All |
| `user_achievements` | **R**: Own + public | **R**: Public | **R**: Public | **R**: Public | **R**: All · **C**: RPC only | **R**: All · **C**: RPC only |
| `competitions`, `competition_tasks` | **R**: Published/Active | **R**: Published | **R**: Published | **CRUD**: All | **CRUD**: All | **CRUD**: All |
| `competition_participants` | **R**: All · **C**: Own join | **R**: All | **R**: All | **R/U**: All | **R/U**: All | **R/U**: All |
| `announcements` | **R**: Targeted (`all`, own cohort, own user) | Same | Same | **CRUD**: All | **CRUD**: All | **CRUD**: All |
| `notifications`, `notification_preferences` | **R/U**: Own | **R/U**: Own | **R/U**: Own | **R/U**: Own | **R/U**: Own | **R/U**: Own |
| `admin_audit_logs` | **None** | **None** | **None** | **None** | **R**: All | **R**: All (No U/D) |

## 4. Storage, Secrets, Audit & OWASP Controls

- **Supabase Storage Buckets**:
  - `submission-evidence` (private): Path `<user_id>/<task_id>/<uuid>-<filename>`. Upload via short-lived signed URLs (`POST /api/v1/uploads/sign`, max 10 MB, MIME allowlist). Reviewers read via short-lived signed download URLs.
  - `domain-assets` (public read, `training_admin` / `super_admin` / `domain_manager` write).
- **Secret Management**: `SUPABASE_SERVICE_ROLE_KEY` is server-only (never prefixed with `NEXT_PUBLIC_`, never imported in Client Components).
- **Audit Logging**: Every admin mutation (role changes, student status changes, CSV imports, manual XP adjustments, domain/task publish, submission reviews) writes an immutable `admin_audit_logs` record with `actor_id`, `before_state`, `after_state`, `ip_address`, and `request_id`.
- **OWASP Top 10 Mitigations**: Parameterized SQL/PostgREST queries (A03), server-side `getUser()` + RLS (A01), strict Zod + URL allowlist preventing SSRF/XSS (A03/A10), rate limiting & signed uploads (A04), HSTS/CSP/CSRF checks (A05).
