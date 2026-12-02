# DEVQUEST — Self-Hosted Authentication & Session Architecture

Replaces Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) while preserving all `/login`, `/register`, `/invite`, `/forgot-password`, `/account-status`, and `/api/v1/me` user flows.

---

## 1. Library Evaluation & Recommendation

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Better Auth (`better-auth`)** | Native PostgreSQL (`pg.Pool`) adapter, `argon2id`/`scrypt` password hashing, `HttpOnly` cookie sessions, Email/Password + GitHub OAuth + Password Reset, `databaseHooks` for atomic `profiles` + `student` role provisioning, TypeScript-first | Newer ecosystem than Auth.js | **Recommended** |
| **Auth.js (`next-auth@5`)** | Mature OAuth providers | Credentials + DB session handling requires extra custom wiring; weaker built-in email/password + reset flows | Secondary |
| **Custom JWT + `bcrypt`** | Full control | High security risk reinventing token rotation, CSRF, OAuth state, and reset flows | **Rejected** |

---

## 2. Session & Cookie Security

- **Database-Backed Sessions (`auth.sessions`)**: Sessions are stored in PostgreSQL rather than stateless long-lived JWTs.
  - **Advantage over Supabase JWTs**: Suspending or deactivating a user in `public.profiles` can immediately `DELETE FROM auth.sessions WHERE user_id = $1`, revoking access on the very next request without waiting for JWT expiry.
- **Cookie Name & Attributes (Implementation Requirement for P2)**:
  - Better Auth is not yet implemented in application code; P2 **must** configure Better Auth's session cookie name as `better-auth.session_token` (with `cookiePrefix: "better-auth"` and `useSecureCookies: false` on local HTTP / `true` in HTTPS production, or explicit `advanced.cookies.session_token.name: "better-auth.session_token"` so the cookie name remains consistent across environments and matches [openapi.yaml](../openapi.yaml)).
  - Required attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (production HTTPS), signed with `AUTH_SECRET` (32+ byte random secret).
- **Password Hashing**: `scrypt` / `argon2id` via Better Auth's built-in crypto (zero custom hashing primitives).

---

## 3. Auth Flows Mapping

| Flow | Previous (Supabase) | New (Better Auth + PostgreSQL) |
| :--- | :--- | :--- |
| **Email/Password Sign-Up** | `supabase.auth.signUp()` + `auth.users` trigger | `authClient.signUp.email()` -> Better Auth `databaseHooks.user.create.after` calls `public.provision_new_user()` (always assigns `student`) |
| **Email/Password Sign-In** | `supabase.auth.signInWithPassword()` | `authClient.signIn.email()` -> verifies hash -> sets `HttpOnly` session cookie |
| **GitHub OAuth** | `supabase.auth.signInWithOAuth({ provider: 'github' })` | Better Auth GitHub provider (`/api/auth/callback/github`) -> provisions `profiles` + `student` role if new |
| **CSV Invite Activation** | `supabase.auth.admin.inviteUserByEmail()` | Admin creates `profiles (status='invited')` + `auth.users` + signed Better Auth reset/invite token emailed to student -> `/invite` sets password & activates account |
| **Password Recovery** | `supabase.auth.resetPasswordForEmail()` | `authClient.forgetPassword()` -> emails time-limited single-use token -> `/invite` / `/reset-password` |
| **Server Verification** | `supabase.auth.getUser()` | `auth.api.getSession({ headers: await headers() })` + `profiles.status === 'active'` check in `requireActiveUser()` |
