# DEVQUEST — Frontend Implementation Guide

> **Readiness Blueprint Only**: Do not scaffold code in Phase 4. Aligns with Next.js App Router, React 19, TypeScript (`strict: true`), and Tailwind CSS.

## 1. Feature-Based Directory Structure

```text
src/
├── app/
│   ├── (auth)/              # /login, /register, /invite, /forgot-password, /account-status
│   ├── (student)/           # /onboarding, /dashboard, /domains, /tasks, /leaderboard, /competitions, /notifications, /profile
│   ├── (admin)/admin/       # /admin, /admin/students, /admin/domains, /admin/tasks, /admin/submissions, /admin/gamification, ...
│   └── api/v1/              # REST Route Handlers (matching docs/openapi.yaml)
├── components/
│   ├── ui/                  # Reusable primitives (Button, Input, Modal, DataTable, ProgressBar, Toast, ...)
│   ├── layout/              # AppShell, StudentSidebar, AdminSidebar, TopBar, MobileBottomNav
│   └── domain/              # DomainCard, TaskCard, ContentCard, XPIndicator, AchievementCard
├── features/                # Feature-scoped client islands, Zod schemas, hooks, and API clients
│   ├── onboarding/
│   ├── domains/
│   ├── tasks/
│   ├── submissions/
│   ├── gamification/
│   ├── notifications/
│   └── admin/
├── lib/
│   ├── supabase/            # server.ts, client.ts, middleware.ts (@supabase/ssr)
│   ├── api/                 # Typed fetch wrapper, Idempotency-Key helper, AppError mapper
│   └── design-tokens.css    # CSS custom properties mapped to tailwind.config / @theme
└── types/                   # Generated Supabase DB types + API DTO types
```

## 2. Server vs. Client Component Boundaries

- **Server Components (Default)**: Page shells, auth/role guards (`supabase.auth.getUser()`), initial data fetching for `/dashboard`, `/domains`, `/domains/[slug]`, `/leaderboard`, `/admin/*`. Never pass `service_role` or sensitive fields into serialized props.
- **Client Components (`"use client"`, Leaf Islands Only)**: Interactive forms (`SubmissionForm`, `TaskBuilder`), optimistic toggles (`SubtaskChecklist`, `MarkAsReadButton`), Realtime notification bell (`NotificationBell`), modals, and filterable queues.

## 3. Forms, Data Loading & Error Handling

- **Forms**: React Hook Form (or native React 19 `useActionState` / controlled state) + **shared Zod schemas** reused on both client validation and `/api/v1` Route Handlers.
- **Data Loading**: Server Component streaming with Next.js `loading.tsx` skeletons matching [COMPONENT_SPECIFICATION.md](./COMPONENT_SPECIFICATION.md); client-side mutations use `router.refresh()` or optimistic local state for instant feedback.
- **Error Boundaries**: Route-level `error.tsx` and `not-found.tsx` in `(student)` and `(admin)` groups; `/api/v1` errors mapped uniformly to inline field errors or `Toast` notifications.
- **Design Tokens**: Define semantic CSS variables in `src/lib/design-tokens.css` (mirroring [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)) and expose them as Tailwind theme tokens so component classes stay consistent (`bg-surface`, `text-primary`, `bg-brand-navy`, `bg-cta-primary`).
