# CareerOS

CareerOS helps students turn their academic background, interests, skills, and goals into a concrete career plan. An eight-step assessment leads to three personalized career directions. Students can choose a direction, follow a milestone roadmap, find free learning resources, track their work, and assess internship or entry-level readiness.

[Open CareerOS](https://careeros-eta-red.vercel.app/) · [Engineering evaluation](EVALUATION.md) · [Deployment handoff](HANDOFF.md)

## Access modes

| Mode | Start | Data and services |
| --- | --- | --- |
| Guest | [Start onboarding](https://careeros-eta-red.vercel.app/onboarding) | Browser-local profile and progress. Live guidance and readiness use the configured AI provider. |
| Demo | [Choose a persona](https://careeros-eta-red.vercel.app/demo) | Curated Engineering, Commerce, and Medical profiles with sample plans and readiness scenarios. Works offline after the app loads. |
| Registered | [Create an account](https://careeros-eta-red.vercel.app/auth?mode=register) | Better Auth email/password sessions and Neon-backed profile, roadmap progress, learning status, and readiness. Existing Guest state can be carried into a new account. |

Readiness results are preparation guidance. The jobs view links to external search portals and does not list vacancies or promise placements.

## Architecture

- **Browser.** React, TypeScript, React Router, and Vite render the SPA. Framer Motion and Three.js support the existing landing and workspace experience. Browser state uses separate Guest, Demo, and account scopes.
- **API.** Vercel Node functions in `api/` call the same services used by the standalone Node HTTP server in `server/index.ts`. Vercel serves direct SPA routes from the built app.
- **AI.** The configured primary provider generates structured responses. The server validates them with Zod, verifies learning URLs, and tries a configured backup provider on supported failures. Production uses Groq `openai/gpt-oss-120b`. A Gemini API key enables the optional fallback.
- **Accounts.** Better Auth issues signed, host-scoped session cookies. The account routes resolve the user from the session and use parameterized queries to persist state in Neon PostgreSQL.

## Local setup

Use Node.js 22 and npm. Vite requires Node.js 22.12 or newer.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:8080. For hot reload, run `npm run dev:server` and `npm run dev` in separate terminals and open the URL printed by Vite. The development server proxies `/api` to the Node server on port 8080.

Copy `.env.example` to the ignored `.env` to enable live services. Demo is available without credentials.

| Variable | Purpose |
| --- | --- |
| `AI_PROVIDER` | `auto`, `groq`, or `gemini`. |
| `AI_MODEL`, `GROQ_MODEL`, `GEMINI_MODEL` | Model selection and optional per-provider overrides. |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Server-side provider credentials. Configure at least one for live guidance. |
| `DATABASE_URL` | Pooled Neon connection for Registered mode and the Vercel rate limiter. |
| `DATABASE_URL_UNPOOLED` | Direct connection to the same database for local migrations. |
| `BETTER_AUTH_SECRET` | Cryptographically generated signing secret of at least 32 characters. |
| `BETTER_AUTH_URL` | Canonical deployment origin. Vercel Production uses the verified HTTPS URL. |
| `PORT` | Standalone Node server port, defaulting to 8080. |

Run `npm run db:migrate` against the intended branch before releasing a deployment that needs new tables or indexes. The migration invokes Better Auth’s migration runner and applies additive CareerOS DDL. Keep the direct connection local and configure the pooled connection as a Vercel Production secret. [Neon connection guide](https://neon.com/docs/get-started/connect-neon)

## Automated checks

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run test:coverage
npm run build
```

`npm test` runs the Vitest unit and integration suites. `npm run test:all` runs both Vitest and Playwright. On Linux CI, use `npx playwright install --with-deps chromium`. V8 coverage writes an HTML report and JSON summary under `coverage/`.

Vitest mocks provider responses and selected database boundaries. The default Playwright suite uses deterministic API fixtures. The opt-in Registered flow can use real Better Auth and a separate database. See the [handoff](HANDOFF.md) for isolation and release verification.

## Security and deployment

Vercel deploys the Vite build and Node functions from this workspace. Configure production credentials as server-side secrets, run the database migration, and verify the canonical public URL after promotion. `.env` and generated reports are excluded from the source upload.

Account operations use session-derived identity and an origin check on writes. AI and account payloads are bounded, generated links are checked before use, and production Vercel instances share request quotas through Neon. The security and test evidence, including remaining risks, is in [EVALUATION.md](EVALUATION.md).

Email ownership verification and password-reset delivery need an email provider. Demo samples are illustrative, and live recommendations should be checked against current academic and employer requirements. The published deployment currently uses Groq without a Gemini fallback credential.
