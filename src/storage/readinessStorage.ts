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

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isQuestionFeedbackEntry(value: unknown): boolean {
  return (
    isPlainRecord(value) &&
    typeof value.questionId === 'string' &&
    typeof value.prompt === 'string' &&
    typeof value.topic === 'string' &&
    typeof value.selectedOption === 'string' &&
    typeof value.assessment === 'string' &&
    typeof value.isStrong === 'boolean'
  );
}

function isDiscoveryPlatformEntry(value: unknown): boolean {
  return (
    isPlainRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.url === 'string' &&
    typeof value.focus === 'string' &&
    typeof value.howToUse === 'string'
  );
}

export function isStoredReadinessEntry(value: unknown): value is ReadinessEvaluationResult {
  return (
    isPlainRecord(value) &&
    value.schemaVersion === 1 &&
    typeof value.careerId === 'string' &&
    typeof value.summary === 'string' &&
    isStringArray(value.verifiedStrengths) &&
    isStringArray(value.skillGaps) &&
    isStringArray(value.preparationActions) &&
    Array.isArray(value.questionFeedback) &&
    value.questionFeedback.every(isQuestionFeedbackEntry) &&
    Array.isArray(value.discoveryPlatforms) &&
    value.discoveryPlatforms.every(isDiscoveryPlatformEntry)
  );
}

function parseScopedReadinessMap(raw: unknown): {
  map: ScopedReadinessMap;
  discardedMalformed: boolean;
} | null {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.byCareerId)) return null;
  const byCareerId: Record<string, ReadinessEvaluationResult> = {};
  let discardedMalformed = false;
  for (const [careerId, entry] of Object.entries(raw.byCareerId)) {
    if (isStoredReadinessEntry(entry)) {
      byCareerId[careerId] = entry;
    } else {
      discardedMalformed = true;
    }
  }
  return { map: { byCareerId }, discardedMalformed };
}

function readReadinessMap(scope: string): ScopedReadinessMap | null {
  const storageKey = `${READINESS_KEY_PREFIX}${scope}`;
  const parsed = parseScopedReadinessMap(parseStorageJson(readStorageItem(storageKey)));
  if (parsed) {
    if (parsed.discardedMalformed) {
      memoryReadiness.set(scope, parsed.map);
      writeStorageItem(storageKey, JSON.stringify(parsed.map));
    }
    return parsed.map;
  }
  return memoryReadiness.get(scope) ?? null;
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
  const validated: Record<string, ReadinessEvaluationResult> = {};
  for (const [careerId, entry] of Object.entries(readinessByCareerId)) {
    if (isStoredReadinessEntry(entry)) {
      validated[careerId] = entry;
    }
  }
  const nextMap: ScopedReadinessMap = { byCareerId: validated };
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
