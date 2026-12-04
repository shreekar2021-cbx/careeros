// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getDemoProfileById } from '../../../src/data/demoProfiles';
import { evaluateDemoReadiness, generateDemoReadinessQuiz } from '../../../src/data/demoReadinessSamples';
import { getDemoSamplePlan } from '../../../src/data/demoSamplePlans';
import {
  getCareerClarityLabel,
  getEducationLabel,
  getLearningTimeLabel,
} from '../../../src/data/onboardingConfig';
import { useActiveCareerIntelligence } from '../../../src/hooks/useActiveCareerIntelligence';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { computeClientProfileFingerprint } from '../../../src/storage/careerIntelligenceStorage';
import {
  activatePersonalSession,
  saveCompletedPersonalProfile,
  selectDemoProfileSession,
} from '../../../src/storage/profileStorage';
import { personalProfile, planFor } from './fixtures';

const alice = { id: 'edge-alice', name: 'Alice', email: 'alice@example.test' };

beforeEach(() => {
  localStorage.clear();
  setActiveRegisteredUser(null);
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('useActiveCareerIntelligence handles empty sessions, switchToPersonal, and error recovery on regenerate', async () => {
  localStorage.setItem('careeros.v1.activeMode', 'personal');
  const emptyHook = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(emptyHook.result.current.loading).toBe(false));
  expect(emptyHook.result.current.session.profile).toBeNull();
  expect(emptyHook.result.current.plan).toBeNull();
  emptyHook.unmount();

  const profile = personalProfile();
  saveCompletedPersonalProfile(profile);
  const cachedPlan = { ...planFor(profile), source: 'groq' as const };
  localStorage.setItem(
    'careeros.v1.intelligence.personal',
    JSON.stringify({
      fingerprint: cachedPlan.profileFingerprint,
      plansByCareerId: { [cachedPlan.selectedCareerId]: cachedPlan },
      activeCareerId: cachedPlan.selectedCareerId,
    }),
  );

  selectDemoProfileSession('demo-commerce');
  const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
  vi.stubGlobal('fetch', fetchMock);

  const { result } = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(result.current.plan).not.toBeNull());
  expect(result.current.session.mode).toBe('demo');

  act(() => result.current.switchToPersonal());
  await waitFor(() => {
    expect(result.current.session.mode).toBe('personal');
    expect(result.current.plan?.selectedCareerId).toBe(cachedPlan.selectedCareerId);
  });

  act(() => result.current.selectCareer(cachedPlan.selectedCareerId));
  act(() => result.current.selectCareer('non-existent-career'));

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Unexpected client crash');
    }),
  );

  act(() => result.current.regenerate());
  await waitFor(() => expect(result.current.error).toBe('Unexpected client crash'));
  expect(result.current.loading).toBe(false);

  setActiveRegisteredUser(alice);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  act(() => result.current.regenerate());
  await waitFor(() => expect(result.current.loading).toBe(false));
});

test('demoSamplePlans resolves by exact id, case-insensitive title, or unknown fallbacks', () => {
  expect(getDemoSamplePlan('non-existent-demo', 'fp')).toBeNull();

  const engineering = getDemoProfileById('demo-engineering');
  expect(engineering).toBeTruthy();

  const byId = getDemoSamplePlan('demo-engineering', 'fp', 'distributed-backend-engineer');
  expect(byId?.matchedRequestedCareer).toBe(true);

  const byTitle = getDemoSamplePlan('demo-engineering', 'fp', 'missing-id', '  Distributed Backend Engineer ');
  expect(byTitle?.matchedRequestedCareer).toBe(true);
  expect(byTitle?.plan.selectedCareerId).toBe('distributed-backend-engineer');

  const unmatched = getDemoSamplePlan('demo-engineering', 'fp', undefined, 'Nonexistent Career');
  expect(unmatched?.matchedRequestedCareer).toBe(false);
  expect(unmatched?.plan.selectedCareerId).toBe('ai-systems-engineer');

  const personal = personalProfile();
  activatePersonalSession();
  expect(computeClientProfileFingerprint(personal)).toBeTruthy();
});

test('demoReadinessSamples and onboardingConfig label helpers cover all bands and edge inputs', () => {
  const commerce = getDemoProfileById('demo-commerce')!;
  const plan = getDemoSamplePlan('demo-commerce', 'fp')!.plan;
  const career = plan.recommendations[0];
  const quiz = generateDemoReadinessQuiz(commerce.profile, career);
  expect(quiz.questions.length).toBeGreaterThanOrEqual(4);

  const allWeak = evaluateDemoReadiness(
    commerce.profile,
    career,
    quiz.questions.map((q) => ({ questionId: q.id, selectedIndex: 3 })),
  );
  expect(allWeak.readinessBand).toBe('Early Foundation');

  const threeStrong = evaluateDemoReadiness(
    commerce.profile,
    career,
    quiz.questions.map((q) => ({ questionId: q.id, selectedIndex: 0 })),
  );
  expect(threeStrong.readinessBand).toBe('Internship Ready');

  const fourStrong = evaluateDemoReadiness(
    commerce.profile,
    career,
    quiz.questions.map((q, idx) => ({ questionId: q.id, selectedIndex: idx === 3 ? 1 : 0 })),
  );
  expect(fourStrong.readinessBand).toBe('Entry-Role Competitive');
  expect(fourStrong.questionFeedback.length).toBe(quiz.questions.length);

  expect(getEducationLabel(null)).toBe('Not specified');
  expect(getEducationLabel('other', '  Bootcamp Grad ')).toBe('Other — Bootcamp Grad');
  expect(getEducationLabel('undergraduate')).toBe('Undergraduate');
  expect(getLearningTimeLabel(null)).toBe('Not specified');
  expect(getLearningTimeLabel('1_hour_day')).toBeTruthy();
  expect(getCareerClarityLabel(null)).toBe('Not specified');
  expect(getCareerClarityLabel('explore_options')).toBeTruthy();
});
