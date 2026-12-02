# CareerOS — Phase 1 Technical Handoff

## Engineering checks and release

On Node.js 22, run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run test:e2e`, and `npm run build`. For CI, install Chromium first with `npx playwright install --with-deps chromium`. Coverage covers application sources and is separate from Playwright results.

To run Registered browser verification against real services, use a database dedicated to tests. An empty, expiring Neon schema-only branch works. Use a separately generated authentication secret, set `NODE_ENV=test` to bypass the local `.env`, and supply the isolated connection URLs and `BETTER_AUTH_URL=http://127.0.0.1:4173` to the backend process. Run `npm run db:migrate` and start the standalone backend on port 8080. Set `CAREEROS_E2E_REAL_AUTH=1` in the browser runner's environment and run `npm run test:e2e -- tests/e2e/account.spec.ts`. The runner builds the app and uses Vite preview on port 4173. AI responses in this test come from browser fixtures.

For deployment, apply additive migrations to the intended Neon branch before uploading application source to the existing Vercel project. Leave the direct database credential local. Confirm the canonical URL and test one Guest and Registered session plus offline Demo. See [EVALUATION.md](EVALUATION.md) for security findings, traceability, and test evidence.

## Vercel production · 2 December 2026

- Public URL is [careeros-eta-red.vercel.app](https://careeros-eta-red.vercel.app/).
- Deployment `dpl_4QjM8dTDPXJ5M21RSr8iKq7s683R` is `READY` in the Vercel `careeros` project. It uses direct source upload and Node.js 22. The workspace has no Git metadata. [Vercel project](https://vercel.com/akshith2009lib-1646/careeros)
- Guest onboarding, live Groq guidance, roadmap, learning links, live readiness, direct URL refresh, and offline Demo passed. See [PROGRESS.md](PROGRESS.md) for verification results.
- Registered mode uses the linked Neon `production` branch. Both direct and pooled connections confirmed all eight tables after migration. The live browser verified sign-up, sign-in, secure cookies, and profile restore in a new session. The smoke test created one synthetic account and profile in Neon.

### Database migration and release procedure

1. Use `neon login` to authorize the CLI for the linked project. Store the pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED` for the same branch in the ignored local `.env`. [Neon connection guide](https://neon.com/docs/get-started/connect-neon)
2. Run `npm run db:migrate` against the direct connection. It applies Better Auth’s migrations and creates CareerOS tables if needed. Vercel handlers expect the schema to be in place before the deployment is activated.
3. For a new database or credential rotation, update the pooled `DATABASE_URL` as a **Production** secret on Vercel and deploy again. Use the canonical HTTPS origin for `BETTER_AUTH_URL`. [Vercel environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables)
4. Check health capability flags, sign up with a smoke-test account from the production origin, verify the secure session cookie, save a profile, then sign in from a fresh browser session and confirm the profile persists.

Changed files include `vercel.json`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `.vercelignore`, `api/auth/sign-up/email.ts`, `api/auth/sign-in/email.ts`, `server/env.ts`, `server/auth.ts`, `server/apiHandler.ts`, `server/migrate.ts`, `PROGRESS.md`, and `HANDOFF.md`. The source upload excludes local `.env` and generated build files.

## Architecture Overview

1. **Access Mode Separation**
   - **Guest Mode** (`accessMode: 'guest'`): Stores profile drafts, completed profiles, career intelligence cache, milestone progress, resource progress, and readiness evaluations in browser storage under `personal` namespaces (`src/storage/accountScope.ts`, `profileStorage.ts`, `careerIntelligenceStorage.ts`, `readinessStorage.ts`).
   - **Demo Mode** (`accessMode: 'demo'`): Serves deterministic sample profiles (`src/data/demoProfiles.ts`), plans (`src/data/demoSamplePlans.ts`), and readiness evaluations (`src/data/demoReadinessSamples.ts`). Works after the app loads even when network access is disabled.
   - **Registered Mode** (`accessMode: 'registered'`): Scopes local client caches to `account.<userId>` (`src/storage/accountScope.ts`), hydrates from Neon Postgres via `GET /api/account/state` on sign-in or reload (`src/context/AuthContext.tsx`, `src/services/accountSync.ts`), pushes incremental updates via `PUT /api/account/state`, and clears local `account.<userId>` caches upon sign-out.

2. **Authentication & Neon Postgres Decision**
   - Selected **Better Auth (`better-auth`)** paired with **`pg` (`Pool`)** and `@neondatabase/serverless` installed for Neon compatibility without introducing Supabase.
   - `server/auth.ts` configures email/password authentication (8–128 characters), signed cookie caching (300 seconds), and built-in rate limiting (30 per minute). Trusted origins come from the configured base URL and Vercel’s deployment metadata. Localhost origins are available in local development. Vercel auth cookies are forced secure.
   - `ensureAuthAndAppSchema()` runs Better Auth’s migration runner followed by CareerOS application table DDL in `server/db.ts`. Run it explicitly before enabling Registered mode on Vercel. The standalone Node server retains lazy initialization.
   - Every `/api/account/state` handler calls `getAuthenticatedUserFromHeaders` first and scopes SQL strictly by verified `user_id = $1`. When `DATABASE_URL` or `BETTER_AUTH_SECRET` is absent, Guest and Demo workflows continue operating uninterrupted while Registered endpoints fail closed with HTTP `503`.

3. **Vercel & Standalone Node Compatibility**
   - **Vercel**: `vercel.json` builds the Vite app into `dist/`, sets a 45-second limit on career functions, and excludes API paths from SPA rewrites. The explicit email handlers cover `/api/auth/sign-up/email` and `/api/auth/sign-in/email`. The shared auth handler also serves session lookup and sign-out.
   - **Node / Cloud Run (`Dockerfile`)**: `server/index.ts` uses Node’s HTTP server, serves `dist/`, routes `/api/auth/*` via Better Auth’s `toNodeHandler`, and delegates the remaining APIs to `server/apiHandler.ts`.

---

## Required Environment Variables & Credentials Needed

| Variable | Required for | Current production status | Notes |
| --- | --- | --- | --- |
| `GROQ_API_KEY` | Live career guidance and readiness | Set as Production secret | Live Groq calls passed. |
| `AI_PROVIDER` / `AI_MODEL` | Primary provider and model | `groq` / `openai/gpt-oss-120b` | 38-second generation abort with a 45-second Vercel function budget. |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional fallback | Unconfigured | Gemini fallback was outside the live verification. |
| `DATABASE_URL` | Registered mode | Set as Production secret | Pooled Neon connection. |
| `DATABASE_URL_UNPOOLED` | Local migrations | Local `.env` | Direct connection for the same Neon database. |
| `BETTER_AUTH_SECRET` | Session signing | Set as Production secret | Generated from 48 random bytes and saved in the ignored local `.env`. |
| `BETTER_AUTH_URL` | Auth origin | Canonical production HTTPS URL | Use separate environment variables for previews. |
| `PORT` | Standalone Node process | Optional | Defaults to 8080. |

---

## Known Limitations & Phase 2/3 Considerations
- Email ownership verification and password-reset email delivery are unconfigured.
- Guest AI endpoints are public. Each function instance maintains its own rate and concurrency limits.
- `vite build` notes that `three` chunk size (`~526 kB`) exceeds the default 500 kB Vite warning threshold (pre-existing Three.js WebGL stage bundle).
