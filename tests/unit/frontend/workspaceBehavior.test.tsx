// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useActiveCareerIntelligence } from '../../../src/hooks/useActiveCareerIntelligence';
import { clearAccountStores, hydrateAccountStores } from '../../../src/services/accountSync';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { loadPersonalCacheForSync } from '../../../src/storage/careerIntelligenceStorage';
import { activatePersonalSession } from '../../../src/storage/profileStorage';
import { profileFromJsonb } from '../../fixtures/serverFixtures';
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
  vi.restoreAllMocks();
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

const milestoneId = plan.roadmap[0].id;
const resourceId = plan.firstLearningResource.id;

test('rehydrates a legacy Registered plan and syncs progress under its original key after a JSONB read', async () => {
  const originalFingerprint = '1lj9jrn';
  const legacyPlan = { ...plan, profileFingerprint: originalFingerprint };
  const key = `${originalFingerprint}:${legacyPlan.selectedCareerId}`;
  const originalProgress = { completedMilestoneIds: [milestoneId], resourceStatuses: {} };
  const state = {
    profile: profileFromJsonb(profile),
    plans: [legacyPlan],
    activeCareerId: legacyPlan.selectedCareerId,
    progressByCareerId: { [key]: originalProgress },
    readinessByCareerId: {},
    updatedAt: profile.updatedAt,
  };
  hydrateAccountStores(alice.id, state);
  const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useActiveCareerIntelligence);

  await waitFor(() => expect(result.current.plan).toEqual(legacyPlan));
  expect(result.current.progress).toEqual(originalProgress);
  expect(fetch).not.toHaveBeenCalled();

  act(() => result.current.updateResourceStatus(resourceId, 'completed'));
  const updatedProgress = { ...originalProgress, resourceStatuses: { [resourceId]: 'completed' } };
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/account/state', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ progressByCareerId: { [key]: updatedProgress } }),
  }));
  expect(loadPersonalCacheForSync(`account.${alice.id}`).progressByCareerId).toEqual({ [key]: updatedProgress });
  expect(loadPersonalCacheForSync(`account.${bob.id}`).progressByCareerId).toEqual({});
});

test('blocks both progress mutations while the loaded plan belongs to another account', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const renders: Array<ReturnType<typeof useActiveCareerIntelligence>> = [];
  const { result } = renderHook(() => {
    const workspace = useActiveCareerIntelligence();
    renders.push(workspace);
    return workspace;
  });
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId));

  await act(async () => {
    hydrateAccountStores(bob.id, { profile, plans: [alternate], activeCareerId: alternate.selectedCareerId, progressByCareerId: {}, readinessByCareerId: {}, updatedAt: profile.updatedAt });
    setActiveRegisteredUser(bob);
  });
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(alternate.selectedCareerId));

  const transition = renders.find((workspace) => workspace.session.accountUserId === bob.id);
  if (!transition) throw new Error('Expected a render during the account switch.');
  expect(transition.session.profile?.id).toBe(profile.id);
  expect(transition.plan).toBeNull();

  act(() => {
    transition.toggleMilestone(milestoneId);
    transition.updateResourceStatus(resourceId, 'completed');
  });

  expect(loadPersonalCacheForSync(`account.${alice.id}`).progressByCareerId).toEqual({});
  expect(loadPersonalCacheForSync(`account.${bob.id}`).progressByCareerId).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
});

test('blocks retained progress callbacks after switching Registered accounts', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId));
  const { toggleMilestone, updateResourceStatus } = result.current;

  await act(async () => {
    hydrateAccountStores(bob.id, { profile, plans: [plan], activeCareerId: plan.selectedCareerId, progressByCareerId: {}, readinessByCareerId: {}, updatedAt: profile.updatedAt });
    setActiveRegisteredUser(bob);
  });
  await waitFor(() => {
    expect(result.current.session.accountUserId).toBe(bob.id);
    expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId);
  });

  act(() => {
    toggleMilestone(milestoneId);
    updateResourceStatus(resourceId, 'completed');
  });

  expect(result.current.progress).toEqual({ completedMilestoneIds: [], resourceStatuses: {} });
  expect(loadPersonalCacheForSync(`account.${alice.id}`).progressByCareerId).toEqual({});
  expect(loadPersonalCacheForSync(`account.${bob.id}`).progressByCareerId).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
});

test('blocks both progress mutations when the plan fingerprint does not match the profile', async () => {
  const stalePlan = { ...plan, profileFingerprint: 'stale-profile' };
  localStorage.setItem(`careeros.v1.intelligence.account.${alice.id}`, JSON.stringify({
    fingerprint: plan.profileFingerprint,
    plansByCareerId: { [plan.selectedCareerId]: stalePlan },
  }));
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(result.current.plan).toEqual(stalePlan));

  act(() => {
    result.current.toggleMilestone(milestoneId);
    result.current.updateResourceStatus(resourceId, 'completed');
  });

  expect(result.current.progress).toEqual({ completedMilestoneIds: [], resourceStatuses: {} });
  expect(loadPersonalCacheForSync(`account.${alice.id}`).progressByCareerId).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['guest', 'registered'] as const)('persists both progress mutations in %s mode', async (accessMode) => {
  const syncProgress = vi.spyOn(await import('../../../src/services/accountSync'), 'syncRegisteredAccountPatch');
  const scope = accessMode === 'registered' ? `account.${alice.id}` : 'personal';
  if (accessMode === 'guest') {
    setActiveRegisteredUser(null);
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify(profile));
    localStorage.setItem('careeros.v1.intelligence.personal', JSON.stringify({
      fingerprint: plan.profileFingerprint,
      plansByCareerId: { [plan.selectedCareerId]: plan },
    }));
    localStorage.setItem('careeros.v1.progress.personal', JSON.stringify({ byCareerId: {} }));
  }
  const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useActiveCareerIntelligence);
  await waitFor(() => expect(result.current.plan?.selectedCareerId).toBe(plan.selectedCareerId));
  expect(result.current.session.accessMode).toBe(accessMode);

  act(() => result.current.toggleMilestone(milestoneId));
  const milestoneProgress = { completedMilestoneIds: [milestoneId], resourceStatuses: {} };
  expect(result.current.progress).toEqual(milestoneProgress);

  act(() => result.current.updateResourceStatus(resourceId, 'completed'));
  const savedProgress = { ...milestoneProgress, resourceStatuses: { [resourceId]: 'completed' } };
  const progressKey = `${plan.profileFingerprint}:${plan.selectedCareerId}`;
  expect(result.current.progress).toEqual(savedProgress);
  expect(loadPersonalCacheForSync(scope).progressByCareerId).toEqual({ [progressKey]: savedProgress });

  if (accessMode === 'guest') {
    expect(syncProgress).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } else {
    expect(syncProgress).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/account/state', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ progressByCareerId: { [progressKey]: milestoneProgress } }),
    }));
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/account/state', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ progressByCareerId: { [progressKey]: savedProgress } }),
    }));
  }
});
