# CareerOS

CareerOS helps students turn their academic background, interests, skills, and goals into a concrete career plan. An eight-step assessment leads to three personalized career directions. Students can choose a direction, follow a milestone roadmap, find free learning resources, track their work, and assess internship or entry-level readiness.

[Live App](https://careeros-eta-red.vercel.app/) · [GitHub Repository](https://github.com/shreekar2021-cbx/careeros) · [Engineering evaluation](EVALUATION.md) · [Deployment handoff](HANDOFF.md) · [Phase 1 progress](PROGRESS.md)

## Access modes

| Mode | Start | Data and services |
| --- | --- | --- |
| Guest | [Start onboarding](https://careeros-eta-red.vercel.app/onboarding) | Browser-local profile and progress. Live guidance and readiness use the configured AI provider. |
| Demo | [Choose a persona](https://careeros-eta-red.vercel.app/demo) | Curated Engineering, Commerce, and Medical profiles with sample plans and readiness scenarios. Works offline after the app loads. |
| Registered | [Create an account](https://careeros-eta-red.vercel.app/auth?mode=register) | Better Auth email/password sessions and Neon-backed profile, roadmap progress, learning status, and readiness. Existing Guest state can be carried into a new account. |

Readiness results are preparation guidance. The jobs view links to external search portals and does not list vacancies or promise placements.

## Application routes

| Route | Purpose |
| --- | --- |
| `/` | Landing experience with Three.js trajectory stage |
| `/onboarding` | Eight-step student profile and assessment flow |
| `/demo` | Offline demo persona picker (Engineering, Commerce, Medical) |
| `/auth` | Email/password sign-in and registration with optional Guest state migration |
| `/dashboard` | Personalized career directions, selected plan overview, and summary |
| `/roadmap` | Interactive milestone roadmap and progress tracking |
| `/learn` | Verified free learning resources and completion tracking |
| `/jobs` | Internship/entry-level readiness diagnostics and external job search portals |
| `/profile` | Student profile inspection and updates |

## Architecture & tech stack

- **Frontend.** React 19, TypeScript, React Router, and Vite render the SPA. Framer Motion and Three.js support the landing and workspace experience. Browser state uses separate Guest, Demo, and account scopes (`src/storage/`).
- **API.** Vercel Node functions in `api/` share request handlers (`server/apiHandler.ts`) with the standalone Node HTTP server in `server/index.ts`. Vercel serves direct SPA routes from `dist/` (`vercel.json`).
- **AI.** The configured primary provider generates structured responses validated with Zod (`server/schemas.ts`), checks learning URLs for safe reachability (`server/resourceReachability.ts`), and tries a configured backup provider on supported failures (`server/careerAiService.ts`). Production uses Groq `openai/gpt-oss-120b`; a Gemini API key enables the optional fallback.
- **Accounts & persistence.** Better Auth (`server/auth.ts`) issues signed, host-scoped session cookies. Account routes resolve the user from the session and use parameterized SQL queries (`server/accountRepository.ts`) to persist state in Neon PostgreSQL.

### API endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Runtime configuration flags (`aiConfigured`, `authConfigured`, `databaseConfigured`, active provider/model) |
| `POST /api/career/intelligence` | Generate three personalized career directions, roadmaps, and learning resources |
| `POST /api/career/readiness` | Generate discipline-specific diagnostic questions and evaluate readiness answers |
| `GET / PUT /api/account/state` | Load or synchronize authenticated user profile, roadmap, learning, and readiness state |
| `/api/auth/*` | Better Auth sign-up, sign-in, sign-out, and session lookup endpoints |

## Project structure

```text
.
├── api/                 # Vercel serverless function entrypoints
├── public/              # Static assets (favicon)
├── server/              # Shared API handlers, Better Auth, Neon DB, AI & readiness services
├── src/
│   ├── app/             # App root, shell, and route definitions
│   ├── components/      # Shared UI, onboarding steps, workspace shell, Three.js stage
│   ├── context/         # Auth session & account sync context
│   ├── data/            # Onboarding config and offline Demo personas/plans/readiness samples
│   ├── hooks/           # Active career intelligence hook
│   ├── pages/           # Landing, Onboarding, Demo, Auth, Dashboard, Roadmap, Learn, Jobs, Profile
│   ├── services/        # Client API wrappers
│   ├── storage/         # Scoped localStorage / in-memory persistence
│   ├── styles/          # Design tokens and global styles
│   ├── types/           # Shared frontend TypeScript models
│   ├── utils/           # Profile validation and transitions
│   └── visual/          # Three.js trajectory engine and shaders
├── tests/
│   ├── unit/            # Vitest frontend, UI, and server unit tests
│   ├── integration/     # Vitest API & server integration tests
│   └── e2e/             # Playwright end-to-end tests
├── Dockerfile           # Multi-stage Node 22 container build
├── vercel.json          # Vercel build, function timeouts, security headers, SPA rewrites
└── .env.example         # Environment variable template
```

## Local setup

Use Node.js 22 and npm (Vite requires Node.js 22.12 or newer).

```sh
git clone https://github.com/shreekar2021-cbx/careeros.git
cd careeros
npm ci
```

Copy [`.env.example`](.env.example) to an ignored `.env` file to enable live AI and Neon/Better Auth services. Demo mode works without credentials.

```sh
npm run build
npm start
```

Open `http://localhost:8080`. For hot reload during development, run `npm run dev:server` and `npm run dev` in separate terminals and open the Vite URL (default `http://localhost:5173`, which proxies `/api` to port `8080`).

### Environment variables

| Variable | Purpose |
| --- | --- |
| `AI_PROVIDER` | `auto`, `groq`, or `gemini`. |
| `AI_MODEL`, `GROQ_MODEL`, `GEMINI_MODEL` | Model selection and optional per-provider overrides. |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Server-side provider credentials. Configure at least one for live guidance. |
| `DATABASE_URL` | Pooled Neon connection for Registered mode and the Vercel rate limiter. |
| `DATABASE_URL_UNPOOLED` | Direct connection to the same database for local migrations. |
| `BETTER_AUTH_SECRET` | Cryptographically generated signing secret of at least 32 characters. |
| `BETTER_AUTH_URL` | Canonical deployment origin. Vercel Production uses the verified HTTPS URL. |
| `PORT` | Standalone Node server port, defaulting to `8080`. |

Run `npm run db:migrate` against the intended Neon branch before releasing a deployment that needs new tables or indexes. The migration invokes Better Auth’s migration runner and applies additive CareerOS DDL (`server/schema.sql`). Keep the direct connection local and configure the pooled connection as a Vercel Production secret. [Neon connection guide](https://neon.com/docs/get-started/connect-neon)

### Docker

The repository includes a multi-stage [`Dockerfile`](Dockerfile) for running the production server on port `8080`:

```sh
docker build -t careeros .
docker run --rm -p 8080:8080 --env-file .env careeros
```

## Automated checks

```sh
npm run lint
npm run format:check
npm run check:dead-code
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run test:coverage
npm run build
```

`npm test` runs the Vitest unit and integration suites. `npm run test:all` runs both Vitest and Playwright. On Linux CI, use `npx playwright install --with-deps chromium`. V8 coverage writes an HTML report and JSON summary under `coverage/`.

CI limits production functions to three nested blocks and enforces cyclomatic complexity limits of 18 across application code and 15 for hooks, services, and API code. Prettier checks the workspace views and selected career modules. Knip checks unused code and dependencies with explicit entries for filesystem routes, database migrations, and Neon tooling.

Vitest mocks provider responses and selected database boundaries. The default Playwright suite uses deterministic API fixtures. The opt-in Registered flow can use real Better Auth and a separate database. See the [handoff](HANDOFF.md) for isolation and release verification.

## Security and deployment

Vercel deploys the Vite build and Node functions from this workspace. Configure production credentials as server-side secrets, run the database migration, and verify the canonical public URL after promotion. `.env` and generated reports are excluded from source uploads and Git.

Account operations use session-derived identity and an origin check on writes. AI and account payloads are bounded, generated links are checked before use, and production Vercel instances share request quotas through Neon. The security and test evidence, including remaining risks, is in [EVALUATION.md](EVALUATION.md).

Email ownership verification and password-reset delivery need an email provider. Demo samples are illustrative, and live recommendations should be checked against current academic and employer requirements. The published deployment currently uses Groq without a Gemini fallback credential.
