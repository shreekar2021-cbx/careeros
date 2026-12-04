import type {
  CareerIntelligencePlan,
  CareerProgressState,
  ResourceProgressStatus,
} from '../types/careerIntelligence';
import type { ProfileMode } from '../types/studentProfile';
import { getPersonalStorageScope } from './accountScope';
import {
  getModeScopeKey,
  isPlainRecord,
  parseEnumMember,
  parseStorageJson,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from './safeStorage';

export { computeProfileFingerprint as computeClientProfileFingerprint } from '../utils/profileFingerprint.js';

const CACHE_KEY_PREFIX = 'careeros.v1.intelligence.';
const PROGRESS_KEY_PREFIX = 'careeros.v1.progress.';
const ACTIVE_CAREER_KEY_PREFIX = 'careeros.v1.activeCareer.';
const RESOURCE_STATUS_VALUES: readonly ResourceProgressStatus[] = [
  'not_started',
  'in_progress',
  'completed',
];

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

export function isStoredPlanEnvelope(value: unknown): value is CareerIntelligencePlan {
  return (
    isPlainRecord(value) &&
    value.schemaVersion === 1 &&
    typeof value.profileFingerprint === 'string' &&
    (value.selectedCareerId === undefined || typeof value.selectedCareerId === 'string') &&
    Array.isArray(value.recommendations) &&
    Array.isArray(value.roadmap)
  );
}

function parseScopedCareerCache(raw: unknown): ScopedCareerCache | null {
  if (!isPlainRecord(raw) || typeof raw.fingerprint !== 'string' || !isPlainRecord(raw.plansByCareerId)) {
    return null;
  }
  const plansByCareerId: Record<string, CareerIntelligencePlan> = {};
  for (const [careerId, plan] of Object.entries(raw.plansByCareerId)) {
    if (isStoredPlanEnvelope(plan)) {
      plansByCareerId[careerId] = plan;
    }
  }
  return { fingerprint: raw.fingerprint, plansByCareerId };
}

function normalizeProgressEntry(raw: unknown): CareerProgressState {
  if (!isPlainRecord(raw)) {
    return { completedMilestoneIds: [], resourceStatuses: {} };
  }
  const completedMilestoneIds = Array.isArray(raw.completedMilestoneIds)
    ? raw.completedMilestoneIds.filter((id): id is string => typeof id === 'string')
    : [];
  const resourceStatuses: Record<string, ResourceProgressStatus> = {};
  if (isPlainRecord(raw.resourceStatuses)) {
    for (const [resourceId, status] of Object.entries(raw.resourceStatuses)) {
      const valid = parseEnumMember(status, RESOURCE_STATUS_VALUES);
      if (valid) resourceStatuses[resourceId] = valid;
    }
  }
  return { completedMilestoneIds, resourceStatuses };
}

function parseScopedProgressMap(raw: unknown): ScopedProgressMap | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.byCareerId)) return null;
  const byCareerId: Record<string, CareerProgressState> = {};
  for (const [entryKey, entry] of Object.entries(raw.byCareerId)) {
    byCareerId[entryKey] = normalizeProgressEntry(entry);
  }
  return { byCareerId };
}

function readCachedCareerMap(scope: string): ScopedCareerCache | null {
  const parsed = parseScopedCareerCache(
    parseStorageJson(readStorageItem(`${CACHE_KEY_PREFIX}${scope}`)),
  );
  return parsed ?? memoryPlanCache.get(scope) ?? null;
}

function readProgressMap(scope: string): ScopedProgressMap | null {
  const parsed = parseScopedProgressMap(
    parseStorageJson(readStorageItem(`${PROGRESS_KEY_PREFIX}${scope}`)),
  );
  return parsed ?? memoryProgress.get(scope) ?? null;
}

export function getSelectedCareerId(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  scope = getModeScopeKey(mode, profileId),
): string | null {
  const fullKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
  const stored = readStorageItem(fullKey);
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
  const scope = getModeScopeKey(mode, profileId);
  const fullKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
  memoryActiveCareer.set(fullKey, careerId);
  writeStorageItem(fullKey, careerId);
}

export function loadCachedCareerPlan(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId?: string | null,
): CareerIntelligencePlan | null {
  const scope = getModeScopeKey(mode, profileId);
  const parsed = readCachedCareerMap(scope);

  if (!parsed || parsed.fingerprint !== fingerprint) return null;

  const targetId =
    careerId ??
    getSelectedCareerId(mode, profileId, fingerprint) ??
    Object.keys(parsed.plansByCareerId)[0];

  return targetId ? parsed.plansByCareerId[targetId] ?? null : null;
}

export function saveCachedCareerPlan(
  mode: ProfileMode,
  profileId: string,
  plan: CareerIntelligencePlan,
): void {
  const scope = getModeScopeKey(mode, profileId);
  const storageKey = `${CACHE_KEY_PREFIX}${scope}`;
  const existing = readCachedCareerMap(scope);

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
  writeStorageItem(storageKey, JSON.stringify(nextCache));
  setSelectedCareerId(mode, profileId, plan.profileFingerprint, plan.selectedCareerId);
}

export function clearScopedCareerCache(mode: ProfileMode, profileId: string): void {
  const scope = getModeScopeKey(mode, profileId);
  memoryPlanCache.delete(scope);
  removeStorageItem(`${CACHE_KEY_PREFIX}${scope}`);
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
  const scope = getModeScopeKey(mode, profileId);
  const parsed = readProgressMap(scope);
  const found = parsed?.byCareerId?.[getProgressEntryKey(fingerprint, careerId)];
  return found ?? { completedMilestoneIds: [], resourceStatuses: {} };
}

function updateCareerProgress(
  mode: ProfileMode,
  profileId: string,
  fingerprint: string,
  careerId: string,
  updater: (prev: CareerProgressState) => CareerProgressState,
): CareerProgressState {
  const scope = getModeScopeKey(mode, profileId);
  const storageKey = `${PROGRESS_KEY_PREFIX}${scope}`;
  const existing = readProgressMap(scope) ?? { byCareerId: {} };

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
  writeStorageItem(storageKey, JSON.stringify(nextMap));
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
  const scope = getModeScopeKey(mode, profileId);
  const storageKey = `${PROGRESS_KEY_PREFIX}${scope}`;
  const existing = readProgressMap(scope);
  if (!existing) return;

  const entryKey = getProgressEntryKey(fingerprint, careerId);
  if (!(entryKey in existing.byCareerId)) return;

  const { [entryKey]: _removed, ...rest } = existing.byCareerId;
  const nextMap: ScopedProgressMap = { byCareerId: rest };
  memoryProgress.set(scope, nextMap);
  writeStorageItem(storageKey, JSON.stringify(nextMap));
  notifyProgressListeners();
}

export function loadPersonalCacheForSync(
  scopeOverride?: string,
): {
  plans: CareerIntelligencePlan[];
  progressByCareerId: Record<string, CareerProgressState>;
} {
  const scope = scopeOverride ?? getPersonalStorageScope();
  const cache = readCachedCareerMap(scope);
  const prog = readProgressMap(scope);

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
    const cachePayload: ScopedCareerCache = { fingerprint, plansByCareerId };
    memoryPlanCache.set(scope, cachePayload);
    writeStorageItem(cacheStorageKey, JSON.stringify(cachePayload));

    if (activeCareerId) {
      const activeKey = `${ACTIVE_CAREER_KEY_PREFIX}${scope}.${fingerprint}`;
      memoryActiveCareer.set(activeKey, activeCareerId);
      writeStorageItem(activeKey, activeCareerId);
    }
  } else {
    memoryPlanCache.delete(scope);
    removeStorageItem(cacheStorageKey);
  }

  const nextProg: ScopedProgressMap = { byCareerId: { ...progressByCareerId } };
  memoryProgress.set(scope, nextProg);
  writeStorageItem(progStorageKey, JSON.stringify(nextProg));
  notifyProgressListeners();
}

export function clearAccountCareerCache(userId: string): void {
  const scope = `account.${userId}`;
  memoryPlanCache.delete(scope);
  memoryProgress.delete(scope);
  removeStorageItem(`${CACHE_KEY_PREFIX}${scope}`);
  removeStorageItem(`${PROGRESS_KEY_PREFIX}${scope}`);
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
