# CareerOS engineering evaluation

This report covers the final engineering phase requested on 3 December 2026. The supplied brief reports a prior overall score of 83.26. Only the official evaluator can score this release.

## Requirements and evidence

The repository and supplied attachment contain no original competition problem statement or complete rubric. PromptWars describes an event-specific problem reveal. The matrix below traces the product requirements in the supplied engineering brief. [PromptWars organizer information](https://promptwars.in/promptwars)

| Requirement | Implementation | Automated evidence | Remaining gap |
| --- | --- | --- | --- |
| Assess academic background, interests, skills, and goals | Eight-step questionnaire, review, and validated student profile in `src/pages/OnboardingPage.tsx`, `src/utils/profileValidation.ts`, and `server/schemas.ts` | Profile validation unit tests and the guest journey in `tests/e2e/career-journey.spec.ts` | The original competition-specific questionnaire requirements were unavailable. |
| Generate personalized recommendations and support career selection | Context-driven Groq or Gemini output, three choices, and a selected career plan in `server/careerAiService.ts`, `src/hooks/useActiveCareerIntelligence.ts`, and `src/pages/DashboardPage.tsx` | Provider and schema unit tests, career API tests, browser choice and retry workflows | AI suggestions depend on the supplied profile and model quality. |
| Deliver an actionable roadmap and free resources | Sequential milestones and verified-resource checks in `src/pages/RoadmapPage.tsx`, `src/pages/LearnPage.tsx`, and `server/careerAiService.ts` | Career schema and resource validation tests and browser roadmap and learning workflows | Third-party pages and access terms can change. |
| Track learning and roadmap progress | Scoped browser cache with Registered synchronization in `src/storage/careerIntelligenceStorage.ts`, `src/services/accountSync.ts`, and `server/accountRepository.ts` | Storage isolation, account API, and browser persistence tests | Guest state is local to its browser unless migrated. |
| Assess internship and job readiness | Scenario quiz, feedback, preparation steps, and external portals in `src/pages/JobsPage.tsx`, `server/readinessService.ts`, and `src/services/readinessClient.ts` | Readiness API and browser flows | Results offer preparation guidance. Actual employment opportunities are listed on external portals. |
| Make the experience available without an account | Guest onboarding and curated offline Demo in `src/pages/DemoPage.tsx`, `src/data/demoSamplePlans.ts`, and `src/data/demoReadinessSamples.ts` | Guest browser journey, offline Demo, and scoped state tests | Offline Demo needs the app shell to load first. |
| Support secure Registered persistence | Better Auth on Neon and server-side account scoping in `server/auth.ts`, `server/apiHandler.ts`, and `server/accountRepository.ts` | Auth and account integration tests, Registered browser journey, and isolated Neon run | Email ownership verification and email reset need a delivery service. |

## Prior evaluation criteria

| Criterion | Prior reported score | Evidence for this release |
| --- | ---: | --- |
| Code quality | 86 | TypeScript checks include test sources. Oxlint checks application, APIs, and tests. Review focused on ownership, request boundaries, and lifecycle correctness. |
| Efficiency | 100 | Kept the existing Vite split and lazy Three.js loading. Browser checks exercise cached plan reuse and discourage duplicate AI work. |
| Security | 85 | Review covers user scoping, origins, cookies, credentials, request sizes, abuse controls, outbound checks, dependency reports, and response headers. |
| Testing | 0 | Executable Vitest, React Testing Library, and Playwright suites with deterministic inputs and generated V8 coverage. |
| Problem statement alignment | 93 | The matrix documents the supplied user journey and its checks. Exact PromptWars alignment remains unverified pending the original brief. |
| Additional criterion | 94 | Its label and scoring rubric were unavailable. |

See [PROGRESS.md](PROGRESS.md) for release evidence and [HANDOFF.md](HANDOFF.md) for operating instructions.
