import type { ReadinessEvaluationResult } from '../types/readiness';
import type { ProfileMode } from '../types/studentProfile';
import { getPersonalStorageScope } from './accountScope';
import {
  getModeScopeKey,
  isPlainRecord,
  parseStorageJson,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from './safeStorage';

const READINESS_KEY_PREFIX = 'careeros.v1.readiness.';

interface ScopedReadinessMap {
  byCareerId: Record<string, ReadinessEvaluationResult>;
}

const memoryReadiness = new Map<string, ScopedReadinessMap>();
const readinessListeners = new Set<() => void>();

function notifyReadinessListeners(): void {
  readinessListeners.forEach((listener) => listener());
}

export function subscribeReadinessStorage(listener: () => void): () => void {
  readinessListeners.add(listener);
  return () => {
    readinessListeners.delete(listener);
  };
}

function isStoredReadinessEntry(value: unknown): value is ReadinessEvaluationResult {
  return (
    isPlainRecord(value) &&
    value.schemaVersion === 1 &&
    typeof value.careerId === 'string' &&
    typeof value.summary === 'string' &&
    Array.isArray(value.questionFeedback) &&
    Array.isArray(value.discoveryPlatforms)
  );
}

function parseScopedReadinessMap(raw: unknown): ScopedReadinessMap | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.byCareerId)) return null;
  const byCareerId: Record<string, ReadinessEvaluationResult> = {};
  for (const [careerId, entry] of Object.entries(raw.byCareerId)) {
    if (isStoredReadinessEntry(entry)) {
      byCareerId[careerId] = entry;
    }
  }
  return { byCareerId };
}

function readReadinessMap(scope: string): ScopedReadinessMap | null {
  const parsed = parseScopedReadinessMap(
    parseStorageJson(readStorageItem(`${READINESS_KEY_PREFIX}${scope}`)),
  );
  return parsed ?? memoryReadiness.get(scope) ?? null;
}

export function loadReadinessResult(
  mode: ProfileMode,
  profileId: string,
  careerId: string,
): ReadinessEvaluationResult | null {
  const scope = getModeScopeKey(mode, profileId);
  return readReadinessMap(scope)?.byCareerId?.[careerId] ?? null;
}

export function loadAllPersonalReadinessResults(
  scope = getPersonalStorageScope(),
): Record<string, ReadinessEvaluationResult> {
  const parsed = readReadinessMap(scope);
  return parsed?.byCareerId ? { ...parsed.byCareerId } : {};
}

export function saveReadinessResult(
  mode: ProfileMode,
  profileId: string,
  result: ReadinessEvaluationResult,
): void {
  const scope = getModeScopeKey(mode, profileId);
  const storageKey = `${READINESS_KEY_PREFIX}${scope}`;
  const existing = readReadinessMap(scope) ?? { byCareerId: {} };

  const nextMap: ScopedReadinessMap = {
    byCareerId: {
      ...existing.byCareerId,
      [result.careerId]: result,
    },
  };

  memoryReadiness.set(scope, nextMap);
  writeStorageItem(storageKey, JSON.stringify(nextMap));
  notifyReadinessListeners();
}

export function hydrateAccountReadinessResults(
  userId: string,
  readinessByCareerId: Record<string, ReadinessEvaluationResult>,
): void {
  const scope = `account.${userId}`;
  const storageKey = `${READINESS_KEY_PREFIX}${scope}`;
  const nextMap: ScopedReadinessMap = { byCareerId: { ...readinessByCareerId } };
  memoryReadiness.set(scope, nextMap);
  writeStorageItem(storageKey, JSON.stringify(nextMap));
  notifyReadinessListeners();
}

export function clearAccountReadinessCache(userId: string): void {
  const scope = `account.${userId}`;
  memoryReadiness.delete(scope);
  removeStorageItem(`${READINESS_KEY_PREFIX}${scope}`);
  notifyReadinessListeners();
}
