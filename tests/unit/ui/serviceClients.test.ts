// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDemoProfileById } from '../../../src/data/demoProfiles';
import { generateDemoReadinessQuiz, evaluateDemoReadiness } from '../../../src/data/demoReadinessSamples';
import {
  fetchAuthenticatedAccountState,
  fetchRuntimeCapabilities,
  syncRegisteredAccountPatch,
} from '../../../src/services/accountSync';
import { resolveCareerIntelligence } from '../../../src/services/careerIntelligenceClient';
import { evaluateCareerReadinessAnswers, generateCareerReadinessQuiz } from '../../../src/services/readinessClient';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { clearScopedCareerCache, loadCachedCareerPlan } from '../../../src/storage/careerIntelligenceStorage';
import { loadReadinessResult } from '../../../src/storage/readinessStorage';
import { personalProfile, planFor } from '../frontend/fixtures';

const user = { id: 'client-tests', name: 'Client QA', email: 'client@example.test' };

beforeEach(() => {
  localStorage.clear();
  setActiveRegisteredUser(null);
});

afterEach(() => {
  setActiveRegisteredUser(null);
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('career client', () => {
  beforeEach(() => {
    // The plan cache also lives in memory, outside localStorage.
    clearScopedCareerCache('personal', personalProfile().id);
  });

  it('caches the validated live plan and skips the provider on subsequent visits', async () => {
    const profile = personalProfile();
    const plan = { ...planFor(profile), source: 'groq' as const };
    const fetcher = vi.fn().mockResolvedValue(Response.json(plan));
    vi.stubGlobal('fetch', fetcher);

    await expect(resolveCareerIntelligence('personal', profile)).resolves.toMatchObject({
      plan, fromCache: false,
    });
    await expect(resolveCareerIntelligence('personal', profile)).resolves.toMatchObject({
      plan, fromCache: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects incompatible plans and turns upstream messages into user-facing errors', async () => {
    const profile = personalProfile();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ ...planFor(profile), roadmap: null }))
      .mockResolvedValueOnce(Response.json({ error: 'Career guidance is unavailable.' }, { status: 503 }));
    vi.stubGlobal('fetch', fetcher);

    await expect(resolveCareerIntelligence('personal', profile)).resolves.toMatchObject({
      plan: null, error: expect.stringContaining('invalid plan'),
    });
    await expect(resolveCareerIntelligence('personal', profile)).resolves.toMatchObject({
      plan: null, error: 'Career guidance is unavailable.',
    });
  });

  it('discards an in-flight guest result after an account takes ownership of the workspace', async () => {
    const profile = personalProfile();
    const plan = { ...planFor(profile), source: 'groq' as const };
    let resolveResponse!: (response: Response) => void;
    const pendingResponse = new Promise<Response>((resolve) => { resolveResponse = resolve; });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pendingResponse));

    const work = resolveCareerIntelligence('personal', profile);
    setActiveRegisteredUser(user);
    resolveResponse(Response.json(plan));
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    expect(loadCachedCareerPlan('personal', profile.id, plan.profileFingerprint)).toBeNull();
    setActiveRegisteredUser(null);
    expect(loadCachedCareerPlan('personal', profile.id, plan.profileFingerprint)).toBeNull();
  });
});

describe('readiness client', () => {
  it('generates and evaluates an offline demo without calling the account or provider APIs', async () => {
    const entry = getDemoProfileById('demo-engineering');
    if (!entry) throw new Error('Missing demo profile.');
    const profile = entry.profile;
    const career = planFor(profile).recommendations[0];
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const options = { mode: 'demo' as const, profile, career, completedMilestoneTitles: [] };
    const quiz = await generateCareerReadinessQuiz(options);
    const answers = quiz.questions.map((question) => ({ questionId: question.id, selectedIndex: 0 }));
    const result = await evaluateCareerReadinessAnswers({ ...options, quiz, answers });

    expect(result.questionFeedback).toHaveLength(quiz.questions.length);
    expect(loadReadinessResult('demo', profile.id, career.id)).toEqual(result);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('persists a completed live evaluation within the signed-in account scope', async () => {
    const profile = personalProfile();
    const career = planFor(profile).recommendations[0];
    const quiz = generateDemoReadinessQuiz(profile, career);
    const answers = quiz.questions.map((question) => ({ questionId: question.id, selectedIndex: 0 }));
    const result = { ...evaluateDemoReadiness(profile, career, answers), source: 'groq' as const };
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json(result))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetcher);
    setActiveRegisteredUser(user);

    await expect(evaluateCareerReadinessAnswers({
      mode: 'personal', profile, career, quiz, answers, completedMilestoneTitles: [],
    })).resolves.toEqual(result);
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/account/state', expect.objectContaining({
      method: 'PUT',
      credentials: 'same-origin',
      body: JSON.stringify({ readinessByCareerId: { [career.id]: result } }),
    }));
    expect(loadReadinessResult('personal', profile.id, career.id)).toEqual(result);
    setActiveRegisteredUser(null);
    expect(loadReadinessResult('personal', profile.id, career.id)).toBeNull();
  });
});

describe('account HTTP client', () => {
  it.each([401, 503])('treats an unavailable account session as anonymous (%i)', async (status) => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({}, { status }));
    vi.stubGlobal('fetch', fetcher);
    const controller = new AbortController();
    await expect(fetchAuthenticatedAccountState(controller.signal)).resolves.toBeNull();
    expect(fetcher).toHaveBeenCalledWith('/api/account/state', expect.objectContaining({
      method: 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
    }));
  });

  it('keeps guest edits local and lets the app recover from a health request failure', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetcher);
    await expect(syncRegisteredAccountPatch({ activeCareerId: 'test-career' })).resolves.toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    await expect(fetchRuntimeCapabilities()).resolves.toBeNull();
  });

  it('rejects malformed health and account state payloads at the boundary', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ ok: 'yes', aiConfigured: true }))
      .mockResolvedValueOnce(Response.json({ user: { id: 42 }, state: {} }))
      .mockResolvedValueOnce(Response.json({
        user,
        state: {
          profile: null,
          activeCareerId: null,
          plans: [null],
          progressByCareerId: {},
          readinessByCareerId: {},
          updatedAt: null,
        },
      }));
    vi.stubGlobal('fetch', fetcher);

    await expect(fetchRuntimeCapabilities()).resolves.toBeNull();
    await expect(fetchAuthenticatedAccountState()).resolves.toBeNull();
    await expect(fetchAuthenticatedAccountState()).resolves.toBeNull();
  });
});
