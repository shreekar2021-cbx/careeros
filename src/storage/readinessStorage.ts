import type { ReadinessEvaluationResult } from '../types/readiness';
import type { ProfileMode } from '../types/studentProfile';
import { getPersonalStorageScope } from './accountScope';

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

function getScopeKey(mode: ProfileMode, profileId: string): string {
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
    // Fallback active in memory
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

export function loadReadinessResult(
  mode: ProfileMode,
  profileId: string,
  careerId: string,
): ReadinessEvaluationResult | null {
  const scope = getScopeKey(mode, profileId);
  const parsed =
    safeJson<ScopedReadinessMap>(safeGet(`${READINESS_KEY_PREFIX}${scope}`)) ??
    memoryReadiness.get(scope);

  return parsed?.byCareerId?.[careerId] ?? null;
}

export function loadAllPersonalReadinessResults(scope = getPersonalStorageScope()): Record<
  string,
  ReadinessEvaluationResult
> {
  const parsed =
    safeJson<ScopedReadinessMap>(safeGet(`${READINESS_KEY_PREFIX}${scope}`)) ??
    memoryReadiness.get(scope);
  return parsed?.byCareerId ? { ...parsed.byCareerId } : {};
}

export function saveReadinessResult(
  mode: ProfileMode,
  profileId: string,
  result: ReadinessEvaluationResult,
): void {
  const scope = getScopeKey(mode, profileId);
  const storageKey = `${READINESS_KEY_PREFIX}${scope}`;
  const existing =
    safeJson<ScopedReadinessMap>(safeGet(storageKey)) ??
    memoryReadiness.get(scope) ?? { byCareerId: {} };

  const nextMap: ScopedReadinessMap = {
    byCareerId: {
      ...existing.byCareerId,
      [result.careerId]: result,
    },
  };

  memoryReadiness.set(scope, nextMap);
  safeSet(storageKey, JSON.stringify(nextMap));
  notifyReadinessListeners();
}

export function hydrateAccountReadinessResults(
  userId: string,
  readinessByCareerId: Record<string, ReadinessEvaluationResult>,
): void {
  const scope = `account.${userId}`;
  const storageKey = `${READINESS_KEY_PREFIX}${scope}`;
  const nextMap: ScopedReadinessMap = {
    byCareerId: { ...readinessByCareerId },
  };
  memoryReadiness.set(scope, nextMap);
  safeSet(storageKey, JSON.stringify(nextMap));
  notifyReadinessListeners();
}

export function clearAccountReadinessCache(userId: string): void {
  const scope = `account.${userId}`;
  memoryReadiness.delete(scope);
  safeRemove(`${READINESS_KEY_PREFIX}${scope}`);
  notifyReadinessListeners();
}
