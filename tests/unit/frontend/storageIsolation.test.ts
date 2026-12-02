// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { evaluateDemoReadiness } from '../../../src/data/demoReadinessSamples';
import { personalProfile, planFor } from './fixtures';

let accounts: typeof import('../../../src/storage/accountScope');
let profiles: typeof import('../../../src/storage/profileStorage');
let careers: typeof import('../../../src/storage/careerIntelligenceStorage');
let readiness: typeof import('../../../src/storage/readinessStorage');
let sync: typeof import('../../../src/services/accountSync');

const alice = { id: 'alice', email: 'alice@example.test', name: 'Alice' };
const bob = { id: 'bob', email: 'bob@example.test', name: 'Bob' };

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  [accounts, profiles, careers, readiness, sync] = await Promise.all([
    import('../../../src/storage/accountScope'),
    import('../../../src/storage/profileStorage'),
    import('../../../src/storage/careerIntelligenceStorage'),
    import('../../../src/storage/readinessStorage'),
    import('../../../src/services/accountSync'),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('profile persistence', () => {
  test('prevents a corrupt or incomplete draft from entering profile review', () => {
    localStorage.setItem('careeros.v1.personal.draft', 'invalid JSON');
    expect(profiles.loadOnboardingDraft().currentStepIndex).toBe(0);
    const profile = { ...personalProfile(), schemaVersion: 1, learningTime: null };
    localStorage.setItem('careeros.v1.personal.draft', JSON.stringify({ profile, currentStepIndex: 7, inSummary: true }));
    expect(profiles.loadOnboardingDraft()).toMatchObject({ currentStepIndex: 6, inSummary: false });
  });

  test('normalizes older valid profiles and ignores unsupported schema versions', () => {
    const profile = personalProfile();
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify({ ...profile, schemaVersion: 99 }));
    expect(profiles.loadCompletedPersonalProfile()).toBeNull();
    localStorage.setItem('careeros.v1.personal.completed', JSON.stringify({ ...profile, schemaVersion: undefined, academicStage: ` ${profile.academicStage} `, interests: { selected: [' Python ', 'python', null, ''], custom: [' Watercolors '] } }));
    expect(profiles.loadCompletedPersonalProfile()).toMatchObject({
      schemaVersion: 1,
      academicStage: profile.academicStage,
      interests: { selected: ['Python'], custom: ['Watercolors'] },
    });
  });

  test('preserves draft and completed profile in memory when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Unavailable'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Unavailable'); });
    const draft = profiles.createInitialOnboardingDraft();
    expect(profiles.hasResumableProgress(draft)).toBe(false);
    draft.profile = personalProfile();
    draft.currentStepIndex = 3;
    expect(profiles.saveOnboardingDraft(draft).persistedToStorage).toBe(false);
    expect(profiles.loadOnboardingDraft().currentStepIndex).toBe(3);
    expect(profiles.hasResumableProgress(draft)).toBe(true);
    expect(profiles.saveCompletedPersonalProfile(draft.profile).persistedToStorage).toBe(false);
    expect(profiles.loadActiveDashboardSession()).toMatchObject({ accessMode: 'guest', storageAvailable: false, hasPersonalProfile: true });
  });

  test('preserves the Guest profile separately from Demo and two Registered accounts', () => {
    const guest = personalProfile();
    profiles.saveCompletedPersonalProfile(guest);
    expect(profiles.selectDemoProfileSession('nonexistent')).toBeNull();
    profiles.selectDemoProfileSession('demo-commerce');
    expect(profiles.loadActiveDashboardSession()).toMatchObject({ accessMode: 'demo', accountUserId: null, profile: { id: 'demo-commerce' }, hasPersonalProfile: true });

    accounts.setActiveRegisteredUser(alice);
    profiles.activatePersonalSession();
    expect(profiles.loadActiveDashboardSession()).toMatchObject({ accessMode: 'registered', accountUserId: 'alice', profile: null });
    profiles.hydrateRegisteredAccountProfile(alice.id, { ...guest, educationCustom: '', careerPriorities: { selected: ['Impact'], custom: [] } });
    expect(profiles.loadActiveDashboardSession().profile?.careerPriorities.selected).toEqual(['Impact']);

    accounts.setActiveRegisteredUser(bob);
    expect(profiles.loadActiveDashboardSession()).toMatchObject({ accountUserId: 'bob', profile: null });
    profiles.hydrateRegisteredAccountProfile(bob.id, { ...guest, careerPriorities: { selected: ['Creativity'], custom: [] } });
    expect(profiles.loadActiveDashboardSession().profile?.careerPriorities.selected).toEqual(['Creativity']);
    accounts.setActiveRegisteredUser(null);
    expect(profiles.loadActiveDashboardSession()).toMatchObject({ accessMode: 'guest', profile: { careerPriorities: guest.careerPriorities } });
  });

  test('publishes scoped storage and account changes and allows listeners to unsubscribe', () => {
    const accountListener = vi.fn();
    const profileListener = vi.fn();
    const unsubscribeAccount = accounts.subscribeActiveRegisteredUser(accountListener);
    const unsubscribeProfile = profiles.subscribeProfileSession(profileListener);
    accounts.setActiveRegisteredUser(alice);
    accounts.setActiveRegisteredUser({ ...alice });
    expect(accountListener).toHaveBeenCalledTimes(1);
    profiles.activatePersonalSession();
    window.dispatchEvent(new StorageEvent('storage', { key: 'careeros.v1.personal.completed' }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'careeros.v1.account.alice.completed' }));
    expect(profileListener).toHaveBeenCalledTimes(2);
    unsubscribeAccount();
    unsubscribeProfile();
    accounts.setActiveRegisteredUser(null);
    profiles.activatePersonalSession();
    expect(accountListener).toHaveBeenCalledTimes(1);
    expect(profileListener).toHaveBeenCalledTimes(2);
  });
});

describe('career and readiness progress', () => {
  const profile = personalProfile();
  const plan = planFor(profile);
  const career = plan.recommendations[0];
  const { id } = profile;
  const { profileFingerprint: fingerprint, selectedCareerId } = plan;

  test('isolates completion across career choices, profile revisions and access modes', () => {
    careers.toggleMilestoneCompletion('personal', id, fingerprint, selectedCareerId, 'milestone-a');
    expect(careers.setResourceStatus('personal', id, fingerprint, selectedCareerId, 'resource-a', 'completed')).toEqual({ completedMilestoneIds: ['milestone-a'], resourceStatuses: { 'resource-a': 'completed' } });
    expect(careers.loadCareerProgress('personal', id, fingerprint, 'other-career').completedMilestoneIds).toEqual([]);
    expect(careers.loadCareerProgress('personal', id, 'updated-profile', selectedCareerId).completedMilestoneIds).toEqual([]);
    expect(careers.loadCareerProgress('demo', id, fingerprint, selectedCareerId).completedMilestoneIds).toEqual([]);
    accounts.setActiveRegisteredUser(alice);
    expect(careers.loadCareerProgress('personal', id, fingerprint, selectedCareerId).completedMilestoneIds).toEqual([]);
    accounts.setActiveRegisteredUser(null);
    expect(careers.toggleMilestoneCompletion('personal', id, fingerprint, selectedCareerId, 'milestone-a').completedMilestoneIds).toEqual([]);
    careers.clearScopedCareerProgress('personal', id, fingerprint, selectedCareerId);
    expect(careers.loadCareerProgress('personal', id, fingerprint, selectedCareerId).resourceStatuses).toEqual({});
  });

  test('selects the cached plan for the current career and rejects plans for a prior profile', () => {
    const alternate = planFor(profile, 'distributed-backend-engineer');
    careers.saveCachedCareerPlan('personal', id, plan);
    careers.saveCachedCareerPlan('personal', id, alternate);
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint)).toEqual(alternate);
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint, selectedCareerId)).toEqual(plan);
    expect(careers.loadCachedCareerPlan('personal', id, 'another-fingerprint')).toBeNull();
    careers.clearScopedCareerCache('personal', id);
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint)).toBeNull();
  });

  test('copies the selected career, durable progress and readiness from the Guest scope during opt-in migration', () => {
    profiles.saveCompletedPersonalProfile(profile);
    const alternate = planFor(profile, 'distributed-backend-engineer');
    careers.saveCachedCareerPlan('personal', id, plan);
    careers.saveCachedCareerPlan('personal', id, alternate);
    careers.toggleMilestoneCompletion('personal', id, fingerprint, selectedCareerId, 'milestone-a');
    const result = evaluateDemoReadiness(profile, career, []);
    readiness.saveReadinessResult('personal', id, result);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Unavailable'); });
    accounts.setActiveRegisteredUser(alice);

    const patch = sync.buildGuestMigrationPatch();
    expect(patch).toMatchObject({
      profile: { id },
      activeCareerId: alternate.selectedCareerId,
      plans: [plan, alternate],
      progressByCareerId: { [`${fingerprint}:${selectedCareerId}`]: { completedMilestoneIds: ['milestone-a'] } },
      readinessByCareerId: { [selectedCareerId]: result },
    });
    expect(readiness.loadReadinessResult('personal', id, selectedCareerId)).toBeNull();
  });

  test('clears each cached Registered profile and career on sign-out while retaining Guest and Demo data', () => {
    expect(sync.buildGuestMigrationPatch()).toBeNull();
    careers.saveCachedCareerPlan('personal', id, plan);
    const result = evaluateDemoReadiness(profile, career, []);
    readiness.saveReadinessResult('demo', 'demo-engineering', result);
    const progress = { completedMilestoneIds: ['milestone-a'], resourceStatuses: {} };
    accounts.setActiveRegisteredUser(alice);
    sync.hydrateAccountStores(alice.id, { profile, activeCareerId: selectedCareerId, plans: [plan], progressByCareerId: { [`${fingerprint}:${selectedCareerId}`]: progress }, readinessByCareerId: { [selectedCareerId]: result }, updatedAt: null });
    careers.setSelectedCareerId('personal', id, 'older-profile', 'older-career');
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint)).toEqual(plan);
    expect(careers.loadCareerProgress('personal', id, fingerprint, selectedCareerId)).toEqual(progress);
    expect(readiness.loadReadinessResult('personal', id, selectedCareerId)).toEqual(result);
    sync.clearAccountStores(alice.id);
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint)).toBeNull();
    expect(careers.getSelectedCareerId('personal', id, 'older-profile')).toBeNull();
    expect(profiles.loadCompletedPersonalProfile()).toBeNull();
    expect(readiness.loadReadinessResult('personal', id, selectedCareerId)).toBeNull();
    accounts.setActiveRegisteredUser(null);
    expect(careers.loadCachedCareerPlan('personal', id, fingerprint)).toEqual(plan);
    expect(readiness.loadReadinessResult('demo', 'demo-engineering', selectedCareerId)).toEqual(result);
  });

  test('ties account writes to a registered session and handles an unavailable account API', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ error: 'Unavailable' }, { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    expect(await sync.syncRegisteredAccountPatch({ profile })).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    accounts.setActiveRegisteredUser(alice);
    expect(await sync.syncRegisteredAccountPatch({ profile })).toBe(false);
    expect(fetch).toHaveBeenCalledWith('/api/account/state', expect.objectContaining({ method: 'PUT', credentials: 'same-origin' }));
    expect(await sync.fetchAuthenticatedAccountState()).toBeNull();
  });
});
