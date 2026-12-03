import { expect, type BrowserContext, type Page, type Route } from '@playwright/test';
import { generateDemoReadinessQuiz, evaluateDemoReadiness } from '../../src/data/demoReadinessSamples';
import { getDemoSamplePlan } from '../../src/data/demoSamplePlans';
import type { AccountStatePatch, PersistedAccountStatePayload } from '../../src/services/accountSync';
import { computeClientProfileFingerprint } from '../../src/storage/careerIntelligenceStorage';
import type { CareerIntelligencePlan, CareerRecommendation } from '../../src/types/careerIntelligence';
import type { ReadinessAnswerSubmission } from '../../src/types/readiness';
import type { StudentProfile } from '../../src/types/studentProfile';
import { profileFromJsonb } from '../fixtures/serverFixtures';

const fixtureTime = '2026-01-01T00:00:00.000Z';
const user = { id: 'browser-fixture-account', name: 'CareerOS QA', email: 'qa@example.test' };
export const realAuth = process.env.CAREEROS_E2E_REAL_AUTH === '1';

type AIRequest = {
  profile: StudentProfile;
  preferredCareerId?: string;
  action?: 'generate' | 'evaluate';
  career: CareerRecommendation;
  answers?: ReadinessAnswerSubmission[];
};

function careerFixture(request: AIRequest): CareerIntelligencePlan {
  const fingerprint = computeClientProfileFingerprint(request.profile);
  const sample = getDemoSamplePlan('demo-engineering', fingerprint, request.preferredCareerId);
  if (!sample) throw new Error('Engineering test fixture is missing.');
  return { ...sample.plan, source: 'groq', modelUsed: 'fixture-model', generatedAt: fixtureTime };
}

function emptyState(): PersistedAccountStatePayload {
  return {
    profile: null,
    activeCareerId: null,
    plans: [],
    progressByCareerId: {},
    readinessByCareerId: {},
    updatedAt: null,
  };
}

export function mockAccountApi() {
  let registered = false;
  let state = emptyState();

  return async (route: Route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const signedIn = (await request.headerValue('cookie'))?.includes('fixture-auth=registered');

    if (pathname === '/api/auth/sign-up/email' || pathname === '/api/auth/sign-in/email') {
      if (!registered && pathname === '/api/auth/sign-in/email') {
        return route.fulfill({ status: 401, json: { message: 'Invalid credentials' } });
      }
      registered = true;
      return route.fulfill({
        headers: { 'Set-Cookie': 'fixture-auth=registered; Path=/; HttpOnly; SameSite=Lax' },
        json: { user, token: 'test-only-session' },
      });
    }

    if (pathname === '/api/auth/sign-out') {
      return route.fulfill({
        headers: { 'Set-Cookie': 'fixture-auth=; Path=/; HttpOnly; Max-Age=0' },
        json: { success: true },
      });
    }

    if (pathname !== '/api/account/state') {
      return route.fulfill({ status: 404, json: { message: 'Unknown account fixture endpoint' } });
    }
    if (!signedIn) return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } });
    if (request.method() === 'PUT') {
      const patch = request.postDataJSON() as AccountStatePatch;
      const plans = new Map(state.plans.map((plan) => [plan.selectedCareerId, plan]));
      for (const plan of patch.plans ?? []) plans.set(plan.selectedCareerId, plan);
      state = {
        profile: patch.profile ? profileFromJsonb(patch.profile) : state.profile,
        activeCareerId: patch.activeCareerId ?? state.activeCareerId,
        plans: [...plans.values()],
        progressByCareerId: { ...state.progressByCareerId, ...patch.progressByCareerId },
        readinessByCareerId: { ...state.readinessByCareerId, ...patch.readinessByCareerId },
        updatedAt: fixtureTime,
      };
    }
    return route.fulfill({ json: { user, state } });
  };
}

export async function installApiFixtures(
  context: BrowserContext,
  options: {
    failFirstPlan?: boolean;
    account?: ReturnType<typeof mockAccountApi> | 'real';
    beforePlanResponse?: (request: AIRequest) => Promise<void>;
  } = {},
) {
  const planRequests: AIRequest[] = [];
  const readinessRequests: AIRequest[] = [];

  await context.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === '/api/health') {
      if (options.account === 'real') return route.fallback();
      return route.fulfill({ json: { ok: true, aiConfigured: true, authConfigured: Boolean(options.account), databaseConfigured: Boolean(options.account) } });
    }
    if (pathname === '/api/career/intelligence') {
      const payload = request.postDataJSON() as AIRequest;
      planRequests.push(payload);
      if (options.failFirstPlan && planRequests.length === 1) {
        return route.fulfill({ status: 503, json: { error: 'Career guidance is temporarily unavailable.' } });
      }
      if (options.beforePlanResponse) await options.beforePlanResponse(payload);
      return route.fulfill({ json: careerFixture(payload) });
    }
    if (pathname === '/api/career/readiness') {
      const payload = request.postDataJSON() as AIRequest;
      readinessRequests.push(payload);
      if (payload.action === 'generate') {
        const quiz = generateDemoReadinessQuiz(payload.profile, payload.career);
        return route.fulfill({ json: { ...quiz, source: 'groq', generatedAt: fixtureTime } });
      }
      const result = evaluateDemoReadiness(payload.profile, payload.career, payload.answers ?? []);
      return route.fulfill({ json: { ...result, source: 'groq', evaluatedAt: fixtureTime } });
    }
    if (options.account === 'real') return route.fallback();
    if (options.account) return options.account(route);
    return route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } });
  });

  return { planRequests, readinessRequests };
}

export async function completeOnboarding(page: Page) {
  const answers = [
    'Undergraduate',
    'Engineering & Computer Science',
    '3rd Year',
    'Software & Product Engineering',
    'Programming (Python / JS / C++)',
    'I want to explore my options.',
    '45–60 minutes / day',
    'Job stability',
  ];

  for (const [index, label] of answers.entries()) {
    await page.locator('fieldset').getByText(label, { exact: true }).click();
    await page.getByRole('button', { name: index === answers.length - 1 ? 'Review Answers' : 'Continue', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'Review your profile before continuing.' })).toBeVisible();
  await page.getByRole('button', { name: 'Discover My Career Path' }).click();
  await expect(page).toHaveURL('/dashboard');
}

export async function loadEngineeringDemo(page: Page) {
  await page.goto('/demo');
  await page.getByRole('button', { name: /Engineering student/ }).click();
  await expect(page.getByText('Sample Offline Plan')).toBeVisible();
}

export async function completeReadiness(page: Page) {
  await page.getByRole('button', { name: 'Start Readiness Assessment' }).click();
  const submit = page.getByRole('button', { name: 'Evaluate Readiness & Skill Gaps' });
  await expect(submit).toBeVisible();
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('Select an answer for each diagnostic question');

  const questions = await page.getByRole('group').all();
  expect(questions.length).toBeGreaterThanOrEqual(4);
  for (const question of questions) await question.getByRole('button').first().click();
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Actionable Preparation Plan' })).toBeVisible();
}
