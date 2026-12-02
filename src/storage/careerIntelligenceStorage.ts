import type {
  CareerIntelligencePlan,
  CareerProgressState,
  ResourceProgressStatus,
} from '../types/careerIntelligence';
import type { ProfileMode, StudentProfile } from '../types/studentProfile';
import { getPersonalStorageScope } from './accountScope';

const CACHE_KEY_PREFIX = 'careeros.v1.intelligence.';
const PROGRESS_KEY_PREFIX = 'careeros.v1.progress.';
const ACTIVE_CAREER_KEY_PREFIX = 'careeros.v1.activeCareer.';

interface ScopedCareerCache {
  fingerprint: string;
  plansByCareerId: Record<string, CareerIntelligencePlan>;
}

interface ScopedProgressMap {
  byCareerId: Record<string, CareerProgressState>;
}

const memoryPlanCache = new Map<string, ScopedCareerCache>();
const memoryProgress = new Map<string, ScopedProgressMap>();
const memoryActiveCareer = new Map<string, string>();
const progressListeners = new Set<() => void>();

function notifyProgressListeners(): void {
  progressListeners.forEach((listener) => listener());
}

export function subscribeCareerProgress(listener: () => void): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export function computeClientProfileFingerprint(profile: StudentProfile): string {
  const canonical = JSON.stringify({
    educationLevel: profile.educationLevel,
    educationCustom: profile.educationCustom.trim(),
    discipline: profile.academicDiscipline,
    stage: profile.academicStage,
    interests: [...profile.interests.selected, ...profile.interests.custom],
    skills: profile.skills,
    aspirations: profile.careerAspirations,
    learningTime: profile.learningTime,
    priorities: [
      ...profile.careerPriorities.selected,
      ...profile.careerPriorities.custom,
    ],
  });

  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getScopeKey(mode: ProfileMode, profileId: string): string {
  return mode === 'demo' ? `demo.${profileId}` : getPersonalStorageScope();
}

function safeGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Fallback remains active in memory
  }
}

function safeRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

function safeJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getSelectedCareerId(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  scope = getScopeKey(mode, profileId),
): string | null {
  const fullKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
  const stored = safeGet(fullKey);
  if (stored) {
    memoryActiveCareer.set(fullKey, stored);
    return stored;
  }
  return memoryActiveCareer.get(fullKey) ?? null;
}

export function setSelectedCareerId(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
): void {
  const scope = getScopeKey(mode, profileId);
  const fullKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
  memoryActiveCareer.set(fullKey, careerId);
  safeSet(fullKey, careerId);
}

export function loadCachedCareerPlan(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId?: string | null,
): CareerIntelligencePlan | null {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${CACHE_KEY_PREFIX}${scope}`;
  const parsed =
    safeJson<ScopedCareerCache>(safeGet(storageKey)) ?? memoryPlanCache.get(scope) ?? null;

  if (!parsed || parsed.fingerprint !== fingerprint) {
    return null;
  }

  const targetId =
    careerId ??
    getSelectedCareerId(mode, profileId, fingerprint) ??
    Object.keys(parsed.plansByCareerId)[0];

  if (!targetId) return null;
  return parsed.plansByCareerId[targetId] ?? null;
}

export function saveCachedCareerPlan(
  mode: ProfileMode,
  profileId: string,
  plan: CareerIntelligencePlan,
): void {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${CACHE_KEY_PREFIX}${scope}`;

  const existing =
    safeJson<ScopedCareerCache>(safeGet(storageKey)) ?? memoryPlanCache.get(scope);

  const nextCache: ScopedCareerCache =
    existing && existing.fingerprint === plan.profileFingerprint
      ? {
          fingerprint: plan.profileFingerprint,
          plansByCareerId: {
            ...existing.plansByCareerId,
            [plan.selectedCareerId]: plan,
          },
        }
      : {
          fingerprint: plan.profileFingerprint,
          plansByCareerId: {
            [plan.selectedCareerId]: plan,
          },
        };

  memoryPlanCache.set(scope, nextCache);
  safeSet(storageKey, JSON.stringify(nextCache));
  setSelectedCareerId(mode, profileId, plan.profileFingerprint, plan.selectedCareerId);
}

export function clearScopedCareerCache(mode: ProfileMode, profileId: string): void {
  const scope = getScopeKey(mode, profileId);
  memoryPlanCache.delete(scope);
  safeRemove(`${CACHE_KEY_PREFIX}${scope}`);
}

function getProgressEntryKey(fingerprint: string, careerId: string): string {
  return `${fingerprint}:${careerId}`;
}

export function loadCareerProgress(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
): CareerProgressState {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${PROGRESS_KEY_PREFIX}${scope}`;
  const parsed =
    safeJson<ScopedProgressMap>(safeGet(storageKey)) ?? memoryProgress.get(scope);

  const entryKey = getProgressEntryKey(fingerprint, careerId);
  const found = parsed?.byCareerId?.[entryKey];
  return {
    completedMilestoneIds: Array.isArray(found?.completedMilestoneIds)
      ? found.completedMilestoneIds
      : [],
    resourceStatuses: found?.resourceStatuses ?? {},
  };
}

function updateCareerProgress(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
  updater: (prev: CareerProgressState) => CareerProgressState,
): CareerProgressState {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${PROGRESS_KEY_PREFIX}${scope}`;
  const existing =
    safeJson<ScopedProgressMap>(safeGet(storageKey)) ??
    memoryProgress.get(scope) ?? { byCareerId: {} };

  const current = loadCareerProgress(mode, profileId, fingerprint, careerId);
  const updated = updater(current);
  const entryKey = getProgressEntryKey(fingerprint, careerId);
  const nextMap: ScopedProgressMap = {
    byCareerId: {
      ...existing.byCareerId,
      [entryKey]: updated,
    },
  };

  memoryProgress.set(scope, nextMap);
  safeSet(storageKey, JSON.stringify(nextMap));
  notifyProgressListeners();
  return updated;
}

export function toggleMilestoneCompletion(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
  milestoneId: string,
): CareerProgressState {
  return updateCareerProgress(mode, profileId, fingerprint, careerId, (prev) => {
    const exists = prev.completedMilestoneIds.includes(milestoneId);
    return {
      ...prev,
      completedMilestoneIds: exists
        ? prev.completedMilestoneIds.filter((id) => id !== milestoneId)
        : [...prev.completedMilestoneIds, milestoneId],
    };
  });
}

export function setResourceStatus(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
  resourceId: string,
  status: ResourceProgressStatus,
): CareerProgressState {
  return updateCareerProgress(mode, profileId, fingerprint, careerId, (prev) => ({
    ...prev,
    resourceStatuses: {
      ...prev.resourceStatuses,
      [resourceId]: status,
    },
  }));
}

export function clearScopedCareerProgress(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
): void {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${PROGRESS_KEY_PREFIX}${scope}`;
  const existing =
    safeJson<ScopedProgressMap>(safeGet(storageKey)) ?? memoryProgress.get(scope);
  if (!existing) return;

  const entryKey = getProgressEntryKey(fingerprint, careerId);
  if (!(entryKey in existing.byCareerId)) return;

  const { [entryKey]: _removed, ...rest } = existing.byCareerId;
  const nextMap: ScopedProgressMap = { byCareerId: rest };
  memoryProgress.set(scope, nextMap);
  safeSet(storageKey, JSON.stringify(nextMap));
  notifyProgressListeners();
}

export function loadPersonalCacheForSync(
  scopeOverride?: string,
): {
  plans: CareerIntelligencePlan[];
  progressByCareerId: Record<string, CareerProgressState>;
} {
  const scope = scopeOverride ?? getPersonalStorageScope();
  const cache =
    safeJson<ScopedCareerCache>(safeGet(`${CACHE_KEY_PREFIX}${scope}`)) ??
    memoryPlanCache.get(scope);
  const prog =
    safeJson<ScopedProgressMap>(safeGet(`${PROGRESS_KEY_PREFIX}${scope}`)) ??
    memoryProgress.get(scope);

  return {
    plans: cache?.plansByCareerId ? Object.values(cache.plansByCareerId) : [],
    progressByCareerId: prog?.byCareerId ? { ...prog.byCareerId } : {},
  };
}

export function hydrateAccountCareerCache(
  userId: string,
  fingerprint: string | null,
  activeCareerId: string | null,
  plans: CareerIntelligencePlan[],
  progressByCareerId: Record<string, CareerProgressState>,
): void {
  const scope = `account.${userId}`;
  const cacheStorageKey = `${CACHE_KEY_PREFIX}${scope}`;
  const progStorageKey = `${PROGRESS_KEY_PREFIX}${scope}`;

  const matchingPlans = fingerprint
    ? plans.filter((p) => p.profileFingerprint === fingerprint)
    : plans;

  if (matchingPlans.length > 0 && fingerprint) {
    const plansByCareerId: Record<string, CareerIntelligencePlan> = {};
    for (const plan of matchingPlans) {
      plansByCareerId[plan.selectedCareerId] = plan;
    }
    const cachePayload: ScopedCareerCache = {
      fingerprint,
      plansByCareerId,
    };
    memoryPlanCache.set(scope, cachePayload);
    safeSet(cacheStorageKey, JSON.stringify(cachePayload));

    if (activeCareerId) {
      const activeKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
      memoryActiveCareer.set(activeKey, activeCareerId);
      safeSet(activeKey, activeCareerId);
    }
  } else {
    memoryPlanCache.delete(scope);
    safeRemove(cacheStorageKey);
  }

  const nextProg: ScopedProgressMap = {
    byCareerId: { ...progressByCareerId },
  };
  memoryProgress.set(scope, nextProg);
  safeSet(progStorageKey, JSON.stringify(nextProg));
  notifyProgressListeners();
}

export function clearAccountCareerCache(userId: string): void {
  const scope = `account.${userId}`;
  memoryPlanCache.delete(scope);
  memoryProgress.delete(scope);
  safeRemove(`${CACHE_KEY_PREFIX}${scope}`);
  safeRemove(`${PROGRESS_KEY_PREFIX}${scope}`);
  const prefix = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.`;
  for (const key of memoryActiveCareer.keys()) {
    if (key.startsWith(prefix)) memoryActiveCareer.delete(key);
  }
  try {
    const storage = window.localStorage;
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      const key = storage.key(index);
      if (key?.startsWith(prefix)) storage.removeItem(key);
    }
  } catch {
    // The in-memory cache has already been cleared if browser storage is unavailable.
  }
  notifyProgressListeners();
}
