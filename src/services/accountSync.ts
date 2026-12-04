import {
  clearAccountCareerCache,
  computeClientProfileFingerprint,
  getSelectedCareerId,
  hydrateAccountCareerCache,
  isStoredPlanEnvelope,
  loadPersonalCacheForSync,
} from '../storage/careerIntelligenceStorage';
import { normalizeStudentProfile } from '../storage/profileNormalization';
import {
  clearRegisteredLocalProfile,
  hydrateRegisteredAccountProfile,
  loadGuestCompletedProfile,
} from '../storage/profileStorage';
import {
  clearAccountReadinessCache,
  hydrateAccountReadinessResults,
  isStoredReadinessEntry,
  loadAllPersonalReadinessResults,
} from '../storage/readinessStorage';
import {
  getActiveRegisteredUser,
  type AuthenticatedAccountUser,
} from '../storage/accountScope';
import { isPlainRecord } from '../storage/safeStorage';
import type {
  CareerIntelligencePlan,
  CareerProgressState,
} from '../types/careerIntelligence';
import type { ReadinessEvaluationResult } from '../types/readiness';
import type { StudentProfile } from '../types/studentProfile';

export interface RuntimeCapabilities {
  ok: boolean;
  aiConfigured: boolean;
  provider: 'groq' | 'gemini' | null;
  model: string;
  fallbackAvailable: boolean;
  authConfigured: boolean;
  databaseConfigured: boolean;
}

export interface PersistedAccountStatePayload {
  profile: StudentProfile | null;
  activeCareerId: string | null;
  plans: CareerIntelligencePlan[];
  progressByCareerId: Record<string, CareerProgressState>;
  readinessByCareerId: Record<string, ReadinessEvaluationResult>;
  updatedAt: string | null;
}

export interface AccountStatePatch {
  expectedUserId?: string;
  profile?: StudentProfile | null;
  activeCareerId?: string | null;
  plans?: CareerIntelligencePlan[];
  progressByCareerId?: Record<string, CareerProgressState>;
  readinessByCareerId?: Record<string, ReadinessEvaluationResult>;
  clearProfile?: boolean;
}

function isRuntimeCapabilities(value: unknown): value is RuntimeCapabilities {
  if (!isPlainRecord(value)) return false;
  const providerValid = value.provider === null || value.provider === 'groq' || value.provider === 'gemini';
  return (
    typeof value.ok === 'boolean' &&
    typeof value.aiConfigured === 'boolean' &&
    providerValid &&
    typeof value.model === 'string' &&
    typeof value.fallbackAvailable === 'boolean' &&
    typeof value.authConfigured === 'boolean' &&
    typeof value.databaseConfigured === 'boolean'
  );
}

function isAuthenticatedAccountUser(value: unknown): value is AuthenticatedAccountUser {
  return (
    isPlainRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.email === 'string' &&
    typeof value.name === 'string'
  );
}

function isValidProgressEntryRecord(value: unknown): boolean {
  return (
    isPlainRecord(value) &&
    Array.isArray(value.completedMilestoneIds) &&
    value.completedMilestoneIds.every((id) => typeof id === 'string') &&
    isPlainRecord(value.resourceStatuses)
  );
}

function isPersistedAccountStatePayload(value: unknown): value is PersistedAccountStatePayload {
  if (!isPlainRecord(value)) return false;
  if (value.profile !== null && normalizeStudentProfile(value.profile) === null) return false;
  if (value.activeCareerId !== null && typeof value.activeCareerId !== 'string') return false;
  if (!Array.isArray(value.plans) || !value.plans.every(isStoredPlanEnvelope)) return false;
  if (
    !isPlainRecord(value.progressByCareerId) ||
    !Object.values(value.progressByCareerId).every(isValidProgressEntryRecord)
  ) {
    return false;
  }
  if (
    !isPlainRecord(value.readinessByCareerId) ||
    !Object.values(value.readinessByCareerId).every(isStoredReadinessEntry)
  ) {
    return false;
  }
  return value.updatedAt === null || typeof value.updatedAt === 'string';
}

function isAuthenticatedAccountResponse(
  value: unknown,
): value is { user: AuthenticatedAccountUser; state: PersistedAccountStatePayload } {
  return (
    isPlainRecord(value) &&
    isAuthenticatedAccountUser(value.user) &&
    isPersistedAccountStatePayload(value.state)
  );
}

export async function fetchRuntimeCapabilities(signal?: AbortSignal): Promise<RuntimeCapabilities | null> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store', signal });
    if (!res.ok) return null;
    const data: unknown = await res.json().catch(() => null);
    return isRuntimeCapabilities(data) ? data : null;
  } catch {
    return null;
  }
}

export async function fetchAuthenticatedAccountState(signal?: AbortSignal): Promise<{
  user: AuthenticatedAccountUser;
  state: PersistedAccountStatePayload;
} | null> {
  try {
    const res = await fetch('/api/account/state', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    });
    if (res.status === 401 || res.status === 503 || !res.ok) {
      return null;
    }
    const data: unknown = await res.json().catch(() => null);
    return isAuthenticatedAccountResponse(data) ? data : null;
  } catch {
    return null;
  }
}

export interface AccountPatchSyncResult {
  ok: boolean;
  status: number;
  account: {
    user: AuthenticatedAccountUser;
    state: PersistedAccountStatePayload;
  } | null;
}

export async function syncRegisteredAccountPatchWithState(
  patch: AccountStatePatch,
): Promise<AccountPatchSyncResult> {
  const activeUser = getActiveRegisteredUser();
  if (!activeUser || (patch.expectedUserId !== undefined && activeUser.id !== patch.expectedUserId)) {
    return { ok: false, status: 409, account: null };
  }

  try {
    const res = await fetch('/api/account/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, account: null };
    }
    const data: unknown = await res.json().catch(() => null);
    return {
      ok: true,
      status: res.status,
      account: isAuthenticatedAccountResponse(data) ? data : null,
    };
  } catch {
    return { ok: false, status: 0, account: null };
  }
}

export async function syncRegisteredAccountPatch(
  patch: AccountStatePatch,
): Promise<boolean> {
  return (await syncRegisteredAccountPatchWithState(patch)).ok;
}

export function hydrateAccountStores(
  userId: string,
  state: PersistedAccountStatePayload,
): void {
  hydrateRegisteredAccountProfile(userId, state.profile);
  const fingerprint = state.profile
    ? computeClientProfileFingerprint(state.profile)
    : null;
  hydrateAccountCareerCache(
    userId,
    fingerprint,
    state.activeCareerId,
    state.plans,
    state.progressByCareerId,
  );
  hydrateAccountReadinessResults(userId, state.readinessByCareerId);
}

export function clearAccountStores(userId: string): void {
  clearRegisteredLocalProfile(userId);
  clearAccountCareerCache(userId);
  clearAccountReadinessCache(userId);
}

export function buildGuestMigrationPatch(): AccountStatePatch | null {
  const guestProfile = loadGuestCompletedProfile();
  if (!guestProfile) return null;

  const { plans, progressByCareerId } = loadPersonalCacheForSync('personal');
  const guestReadiness = loadAllPersonalReadinessResults('personal');
  const fingerprint = computeClientProfileFingerprint(guestProfile);
  const activeCareerId =
    getSelectedCareerId('personal', guestProfile.id, fingerprint, 'personal') ??
    plans[0]?.selectedCareerId ??
    null;

  return {
    profile: guestProfile,
    activeCareerId,
    plans,
    progressByCareerId,
    readinessByCareerId: guestReadiness,
  };
}

export function getRegisteredProgressKey(
  fingerprint: string,
  careerId: string,
): string {
  return `${fingerprint}:${careerId}`;
}
