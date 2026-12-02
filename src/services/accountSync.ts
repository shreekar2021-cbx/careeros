import {
  clearAccountCareerCache,
  computeClientProfileFingerprint,
  getSelectedCareerId,
  hydrateAccountCareerCache,
  loadPersonalCacheForSync,
} from '../storage/careerIntelligenceStorage';
import {
  clearRegisteredLocalProfile,
  hydrateRegisteredAccountProfile,
  loadGuestCompletedProfile,
} from '../storage/profileStorage';
import {
  clearAccountReadinessCache,
  hydrateAccountReadinessResults,
  loadAllPersonalReadinessResults,
} from '../storage/readinessStorage';
import {
  getActiveRegisteredUser,
  type AuthenticatedAccountUser,
} from '../storage/accountScope';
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
  profile?: StudentProfile | null;
  activeCareerId?: string | null;
  plans?: CareerIntelligencePlan[];
  progressByCareerId?: Record<string, CareerProgressState>;
  readinessByCareerId?: Record<string, ReadinessEvaluationResult>;
  clearProfile?: boolean;
}

export async function fetchRuntimeCapabilities(signal?: AbortSignal): Promise<RuntimeCapabilities | null> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store', signal });
    if (!res.ok) return null;
    return (await res.json()) as RuntimeCapabilities;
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
    if (res.status === 401 || res.status === 503) {
      return null;
    }
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as {
      user: AuthenticatedAccountUser;
      state: PersistedAccountStatePayload;
    };
  } catch {
    return null;
  }
}

export async function syncRegisteredAccountPatch(
  patch: AccountStatePatch,
): Promise<boolean> {
  if (!getActiveRegisteredUser()) return false;

  try {
    const res = await fetch('/api/account/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify(patch),
    });
    return res.ok;
  } catch {
    return false;
  }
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

