// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useActiveCareerIntelligence } from '../../../src/hooks/useActiveCareerIntelligence';
import { clearAccountStores, hydrateAccountStores } from '../../../src/services/accountSync';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { activatePersonalSession } from '../../../src/storage/profileStorage';
import { personalProfile, planFor } from './fixtures';

const alice = { id: 'hook-alice', name: 'Alice', email: 'alice@example.test' };
const bob = { id: 'hook-bob', name: 'Bob', email: 'bob@example.test' };
const profile = personalProfile();
const plan = { ...planFor(profile), source: 'groq' as const };
const alternate = { ...planFor(profile, 'distributed-backend-engineer'), source: 'groq' as const };

beforeEach(() => {
  localStorage.clear();
  clearAccountStores(alice.id);
  clearAccountStores(bob.id);
  setActiveRegisteredUser(alice);
  hydrateAccountStores(alice.id, { profile, plans: [plan, alternate], activeCareerId: plan.selectedCareerId, progressByCareerId: {}, readinessByCareerId: {}, updatedAt: profile.updatedAt });
  activatePersonalSession();
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
});

test('restores cached workspace without AI or redundant account writes, then saves an explicit selection', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId));
  expect(fetch).not.toHaveBeenCalled();

  await act(async () => result.current.selectCareer(alternate.selectedCareerId));
  expect(result.current.plan?.selectedCareerId).toBe(alternate.selectedCareerId);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('/api/account/state', expect.objectContaining({ method: 'PUT' }));
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ activeCareerId: alternate.selectedCareerId });
});

test('keeps identical personal profile IDs isolated when the active Registered account changes', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const renders: Array<{ owner: string | null; visibleCareer?: string }> = [];
  const { result } = renderHook(() => {
    const workspace = useActiveCareerIntelligence();
    renders.push({ owner: workspace.session.accountUserId, visibleCareer: workspace.plan?.selectedCareerId });
    return workspace;
  });
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId));
  await act(async () => {
    hydrateAccountStores(bob.id, { profile, plans: [alternate], activeCareerId: alternate.selectedCareerId, progressByCareerId: {}, readinessByCareerId: {}, updatedAt: profile.updatedAt });
    setActiveRegisteredUser(bob);
  });
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(alternate.selectedCareerId));
  expect(renders.filter((render) => render.owner === bob.id)).not.toContainEqual({ owner: bob.id, visibleCareer: plan.selectedCareerId });
  expect(fetch).not.toHaveBeenCalled();
});

const [firstCareer, secondCareer] = plan.recommendations;

test.each([
  {
    scenario: 'a valid selection',
    selectedCareerId: secondCareer.id,
    recommendations: plan.recommendations,
    expectedCareer: secondCareer,
  },
  {
    scenario: 'a missing selection',
    selectedCareerId: undefined,
    recommendations: plan.recommendations,
    expectedCareer: firstCareer,
  },
  {
    scenario: 'an invalid selection',
    selectedCareerId: 'unavailable-career',
    recommendations: plan.recommendations,
    expectedCareer: firstCareer,
  },
  {
    scenario: 'no recommendations',
    selectedCareerId: firstCareer.id,
    recommendations: [],
    expectedCareer: null,
  },
])('derives the active career for $scenario', async ({ selectedCareerId, recommendations, expectedCareer }) => {
  const cachedPlan = { ...plan, selectedCareerId, recommendations };
  localStorage.setItem(`careeros.v1.intelligence.account.${alice.id}`, JSON.stringify({
    fingerprint: plan.profileFingerprint,
    plansByCareerId: { [plan.selectedCareerId]: cachedPlan },
  }));
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);

  const { result } = renderHook(useActiveCareerIntelligence);

  await waitFor(() => expect(result.current.plan).toMatchObject({ recommendations }));
  expect(result.current.plan?.selectedCareerId).toBe(selectedCareerId);
  expect(result.current.activeCareer).toEqual(expectedCareer);
  expect(fetch).not.toHaveBeenCalled();
});
