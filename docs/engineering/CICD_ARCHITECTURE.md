# DEVQUEST — CI/CD Architecture

## 1. Platform Evaluation & Recommendation

Repository remote is hosted on GitHub (`github.com/Sai-shashank-2005/hackathon-trainer.git`).

| Option | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **GitHub Actions (Recommended)** | Native PR checks, branch protection, OIDC/encrypted secrets, free tier for public/small private repos, zero infra to maintain | Hosted runner limits for very heavy jobs | **Primary Choice** |
| **GitLab CI** | Strong pipelines & environments | Requires migrating repo or mirroring from GitHub | Rejected |
| **Woodpecker CI** | Lightweight open-source, Docker-native | Requires self-hosting runner & webhook maintenance | Optional if self-hosting later |
| **Jenkins** | Highly customizable | High operational/plugin maintenance overhead for a small team | Rejected |

## 2. Pipeline Architecture (`ci.yml` + `deploy.yml`)

```mermaid
flowchart LR
    PR["PR / Push"] --> S1["1. Lint & Format + 2. Typecheck"]
    PR --> S2["6. Dependency Audit + 7. Secret Scan"]
    PR --> S3["5. OpenAPI 3.1 Contract Check"]
    S1 --> S4["3. Vitest Unit & Component Tests"]
    S4 --> S5["4. Integration & RLS Tests"]
    S5 --> S6["8. Next.js Production Build"]
    S6 -->|"PR Preview"| S7["9a. Preview Deploy"]
    S6 -->|"Merge to main + Approval"| S8["9b. Prod Deploy + 10. Smoke Tests"]
```

### All 10 Pipeline Stages
1. **Formatting & Linting**: `eslint` + `prettier --check` (fast fail, < 30s).
2. **Type Checking**: `tsc --noEmit` (`strict: true`).
3. **Unit & Component Tests**: `vitest run tests/unit`.
4. **Integration & RLS Tests**: `vitest run tests/integration` (against ephemeral PostgreSQL 17 service container in CI when DB is wired) + Playwright smoke/a11y on critical flows.
5. **API Contract Validation**: Validate `docs/openapi.yaml` syntax/schema + parity with `/api/v1` routes.
6. **Dependency & Vulnerability Scanning**: `npm audit --audit-level=high` + Dependabot alerts.
7. **Secret Scanning**: `gitleaks` (or GitHub native Secret Scanning) on PR diff & repo history.
8. **Production Build**: `next build` (verifies RSC/Client boundaries, zero server secrets/`DATABASE_URL` in client chunks).
9. **Deployment**:
   - *PRs / Staging*: Deploy to isolated Staging Docker Compose stack on VPS.
   - *`main`*: Production VPS Deployment with **required environment approval gate** for DB migrations (`node-pg-migrate up` as `app_migrator`) before/with container rollout.
10. **Post-Deployment Smoke Tests**: `GET /api/v1/domains` health/status check + Playwright read-only smoke check on `/login` and `/domains`.

## 3. Caching, Secrets, Branch Protection & Rollback

- **Build Caching**: `actions/setup-node@v4` with `cache: 'npm'` (or `pnpm`) + `.next/cache` restore/save keyed by `package-lock.json` and source hash.
- **Environment Variables & Secrets**: Stored in GitHub Environment Secrets (`staging`, `production`) and VPS `.env.production` (`chmod 600`)—never committed to Git.
- **Branch Protection (`main`)**: Require PR, >= 1 human approval, conversation resolution, and passing CI status checks (`lint-typecheck`, `test`, `security-scan`, `build`).
- **Failed Deployment & Rollback**: Failed smoke test halts promotion; rollback redeploys the previous tagged Docker image + compensating forward SQL fix if DB schema was touched.
