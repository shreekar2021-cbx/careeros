// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getDemoProfileById } from '../../../src/data/demoProfiles';
import { generateDemoReadinessQuiz, evaluateDemoReadiness } from '../../../src/data/demoReadinessSamples';
import { personalProfile, planFor } from './fixtures';

const profile = personalProfile();
const plan = { ...planFor(profile), source: 'groq' as const };
const career = plan.recommendations[0];
const quiz = generateDemoReadinessQuiz(profile, career);
const answers = quiz.questions.map((q) => ({ questionId: q.id, selectedIndex: 0 }));
const result = evaluateDemoReadiness(profile, career, answers);

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((settle) => { resolve = settle; });
  return { promise, resolve };
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('career guidance request lifecycle', () => {
  const cacheOwner = { id: 'cache-owner', email: 'cache-owner@example.test', name: 'Cache Owner' };

  test.each([
    { scope: 'personal', user: null },
    { scope: `account.${cacheOwner.id}`, user: cacheOwner },
  ])('loads a pre-refactor plan from the $scope cache without fetching', async ({ scope, user }) => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const accounts = await import('../../../src/storage/accountScope');
    accounts.setActiveRegisteredUser(user);

    const fingerprint = '1lj9jrn';
    const cachedPlan = { ...plan, profileFingerprint: fingerprint };
    localStorage.setItem(`careeros.v1.intelligence.${scope}`, JSON.stringify({
      fingerprint,
      plansByCareerId: { [cachedPlan.selectedCareerId]: cachedPlan },
    }));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({
      plan: cachedPlan,
      fromCache: true,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  test('uses a cached career and sends only uncached alternatives to the API', async () => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const alternate = { ...planFor(profile, 'distributed-backend-engineer'), source: 'groq' as const };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(plan))
      .mockResolvedValueOnce(Response.json(alternate));
    vi.stubGlobal('fetch', fetch);
    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({ plan, fromCache: false });
    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({ plan, fromCache: true });
    expect(await client.resolveCareerIntelligence('personal', profile, {
      targetCareerId: alternate.selectedCareerId,
      existingRecommendations: plan.recommendations,
    })).toMatchObject({ plan: alternate, fromCache: false });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ preferredCareerId: alternate.selectedCareerId, existingRecommendations: plan.recommendations });
  });

  test('returns recoverable errors for rejected and malformed successful API responses', async () => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: 'Service busy' }, { status: 503 }))
      .mockResolvedValueOnce(new Response('<html>Proxy failure</html>', { status: 502 }))
      .mockResolvedValueOnce(Response.json({ schemaVersion: 1 }));
    vi.stubGlobal('fetch', fetch);
    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({ plan: null, error: 'Service busy' });
    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({ plan: null, error: 'Career intelligence request failed (502).' });
    expect(await client.resolveCareerIntelligence('personal', profile)).toMatchObject({ plan: null, error: expect.stringContaining('invalid plan') });
  });

  test('keeps all established demo profiles available without touching a failed network', async () => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const fetch = vi.fn().mockRejectedValue(new Error('Network blocked'));
    vi.stubGlobal('fetch', fetch);
    for (const id of ['demo-engineering', 'demo-commerce', 'demo-medical']) {
      const entry = getDemoProfileById(id);
      if (!entry) throw new Error('Demo fixture is missing.');
      const first = await client.resolveCareerIntelligence('demo', entry.profile);
      expect(first.plan?.source).toBe('sample-fallback');
      expect(new Set(first.plan?.recommendations.map((item) => item.id)).size).toBe(3);
      const alternate = first.plan?.recommendations[1];
      expect((await client.resolveCareerIntelligence('demo', entry.profile, { targetCareerId: alternate?.id })).plan?.selectedCareerId).toBe(alternate?.id);
    }
    const unconfigured = await client.resolveCareerIntelligence('demo', { ...profile, id: 'unknown-demo' });
    expect(unconfigured.plan).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('discards an aborted response even when the transport delivers it', async () => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const storage = await import('../../../src/storage/careerIntelligenceStorage');
    const fetch = vi.fn().mockResolvedValue(Response.json(plan));
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const pending = client.resolveCareerIntelligence('personal', profile, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(storage.loadCachedCareerPlan('personal', profile.id, plan.profileFingerprint)).toBeNull();
  });

  test('discards a delayed plan when a different account becomes active', async () => {
    const client = await import('../../../src/services/careerIntelligenceClient');
    const accounts = await import('../../../src/storage/accountScope');
    const storage = await import('../../../src/storage/careerIntelligenceStorage');
    const response = deferredResponse();
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(response.promise));
    const pending = client.resolveCareerIntelligence('personal', profile);
    accounts.setActiveRegisteredUser({ id: 'new-account', email: 'new@example.test', name: 'New Account' });
    response.resolve(Response.json(plan));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(storage.loadCachedCareerPlan('personal', profile.id, plan.profileFingerprint)).toBeNull();
  });
});

describe('readiness assessment lifecycle', () => {
  const assessment = { mode: 'personal' as const, profile, career, completedMilestoneTitles: ['Build a prototype'] };

  test('sends completed milestones, quiz questions and answers to the right API action', async () => {
    const client = await import('../../../src/services/readinessClient');
    const storage = await import('../../../src/storage/readinessStorage');
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(quiz)).mockResolvedValueOnce(Response.json(result));
    vi.stubGlobal('fetch', fetch);
    expect(await client.generateCareerReadinessQuiz(assessment)).toEqual(quiz);
    expect(await client.evaluateCareerReadinessAnswers({ ...assessment, quiz, answers })).toEqual(result);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ action: 'generate', completedMilestoneTitles: ['Build a prototype'] });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ action: 'evaluate', questions: quiz.questions, answers });
    expect(storage.loadReadinessResult('personal', profile.id, career.id)).toEqual(result);
  });

  test('discards a delayed readiness response rather than saving into a new account', async () => {
    const client = await import('../../../src/services/readinessClient');
    const accounts = await import('../../../src/storage/accountScope');
    const storage = await import('../../../src/storage/readinessStorage');
    const response = deferredResponse();
    const fetch = vi.fn().mockReturnValue(response.promise);
    vi.stubGlobal('fetch', fetch);
    const pending = client.evaluateCareerReadinessAnswers({ ...assessment, quiz, answers });
    accounts.setActiveRegisteredUser({ id: 'new-account', email: 'new@example.test', name: 'New Account' });
    response.resolve(Response.json(result));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(storage.loadReadinessResult('personal', profile.id, career.id)).toBeNull();
  });

  test('generates and grades offline scenarios with no provider, account or missing-answer credit', async () => {
    const client = await import('../../../src/services/readinessClient');
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const demo = { ...assessment, mode: 'demo' as const };
    const sample = await client.generateCareerReadinessQuiz(demo);
    expect(sample.source).toBe('sample-fallback');
    expect(sample.questions.length).toBeGreaterThanOrEqual(4);
    const grade = await client.evaluateCareerReadinessAnswers({ ...demo, quiz: sample, answers: [] });
    expect(grade.readinessBand).toBe('Early Foundation');
    expect(grade.verifiedStrengths).toEqual([]);
    expect(grade.questionFeedback.every((item) => item.selectedOption === 'No answer' && !item.isStrong)).toBe(true);
    expect(grade.preparationActions.length).toBeGreaterThanOrEqual(3);
    expect(fetch).not.toHaveBeenCalled();
  });
});
