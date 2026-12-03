import { getDemoProfileById } from '../data/demoProfiles';
import {
  getAccessModeKind,
  getActiveRegisteredUser,
  getPersonalStorageScope,
} from './accountScope';
import {
  createEmptyPersonalProfile,
  createInitialOnboardingDraft,
  hasResumableProgress,
  normalizeStudentProfile,
} from './profileNormalization';
import {
  isPlainRecord,
  parseStorageJson,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from './safeStorage';
import type {
  OnboardingDraftState,
  ProfileMode,
  StudentProfile,
} from '../types/studentProfile';
import {
  TOTAL_ONBOARDING_STEPS,
  findFirstInvalidStep,
} from '../utils/profileValidation';

export { createEmptyPersonalProfile, createInitialOnboardingDraft, hasResumableProgress };

const STORAGE_KEYS = {
  activeMode: 'careeros.v1.activeMode',
  demoProfileId: 'careeros.v1.demo.selectedId',
  storageProbe: 'careeros.v1.storage_probe',
} as const;

function getScopedPersonalKeys(scope = getPersonalStorageScope()) {
  return {
    scope,
    draftKey: `careeros.v1.${scope}.draft`,
    completedKey: `careeros.v1.${scope}.completed`,
  };
}

export interface PersistenceResult {
  persistedToStorage: boolean;
}

// Explicit in-memory fallback isolated per scope when browser localStorage is blocked or exceeds quota
const memoryDraftByScope = new Map<string, OnboardingDraftState>();
const memoryCompletedByScope = new Map<string, StudentProfile>();
let memoryActiveMode: ProfileMode | null = null;
let memoryDemoId: string | null = null;

const sessionListeners = new Set<() => void>();

export function notifyProfileSessionChange(): void {
  sessionListeners.forEach((listener) => listener());
}

export function subscribeProfileSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      sessionListeners.delete(listener);
    };
  }

  const handleStorageEvent = (event: StorageEvent) => {
    const keys = getScopedPersonalKeys();
    if (
      event.key === null ||
      event.key === STORAGE_KEYS.activeMode ||
      event.key === STORAGE_KEYS.demoProfileId ||
      event.key === keys.draftKey ||
      event.key === keys.completedKey
    ) {
      listener();
    }
  };

  window.addEventListener('storage', handleStorageEvent);
  return () => {
    sessionListeners.delete(listener);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

function parseDraftFromStorage(rawStored: unknown): OnboardingDraftState | null {
  if (!isPlainRecord(rawStored) || rawStored.profile === undefined) return null;
  const profile = normalizeStudentProfile(rawStored.profile);
  if (!profile) return null;

  const firstInvalid = findFirstInvalidStep(profile);
  const rawStep =
    typeof rawStored.currentStepIndex === 'number' &&
    Number.isInteger(rawStored.currentStepIndex) &&
    rawStored.currentStepIndex >= 0 &&
    rawStored.currentStepIndex < TOTAL_ONBOARDING_STEPS
      ? rawStored.currentStepIndex
      : 0;

  const canEnterSummary = rawStored.inSummary === true && firstInvalid === null;
  const stepIndex =
    rawStored.inSummary === true && firstInvalid !== null
      ? firstInvalid
      : firstInvalid !== null && rawStep > firstInvalid
        ? firstInvalid
        : rawStep;

  return {
    profile,
    currentStepIndex: stepIndex,
    inSummary: canEnterSummary,
    editingFromSummary: rawStored.editingFromSummary === true && !canEnterSummary,
  };
}

export function loadOnboardingDraft(): OnboardingDraftState {
  const { scope, draftKey } = getScopedPersonalKeys();
  const parsed = parseDraftFromStorage(parseStorageJson(readStorageItem(draftKey)));
  if (parsed) {
    memoryDraftByScope.set(scope, parsed);
    return parsed;
  }

  const cachedMemoryDraft = memoryDraftByScope.get(scope);
  if (cachedMemoryDraft) return cachedMemoryDraft;

  const completed = loadCompletedPersonalProfile();
  if (completed) {
    return {
      profile: completed,
      currentStepIndex: TOTAL_ONBOARDING_STEPS - 1,
      inSummary: true,
      editingFromSummary: false,
    };
  }

  return createInitialOnboardingDraft();
}

export function saveOnboardingDraft(draft: OnboardingDraftState): PersistenceResult {
  const { scope, draftKey } = getScopedPersonalKeys();
  const payload: OnboardingDraftState = {
    ...draft,
    profile: {
      ...draft.profile,
      mode: 'personal',
      updatedAt: new Date().toISOString(),
    },
  };
  memoryDraftByScope.set(scope, payload);
  return { persistedToStorage: writeStorageItem(draftKey, JSON.stringify(payload)) };
}

export function clearOnboardingDraft(): void {
  const { scope, draftKey } = getScopedPersonalKeys();
  memoryDraftByScope.delete(scope);
  removeStorageItem(draftKey);
}

function loadCompletedProfileForScope(scope: string, cacheToMemory: boolean): StudentProfile | null {
  const { completedKey } = getScopedPersonalKeys(scope);
  const parsed = parseStorageJson(readStorageItem(completedKey));
  if (parsed) {
    const profile = normalizeStudentProfile(parsed);
    if (profile && profile.completed && findFirstInvalidStep(profile) === null) {
      if (cacheToMemory) memoryCompletedByScope.set(scope, profile);
      return profile;
    }
  }
  const memoryProfile = memoryCompletedByScope.get(scope);
  return memoryProfile && memoryProfile.completed ? memoryProfile : null;
}

export function loadCompletedPersonalProfile(): StudentProfile | null {
  return loadCompletedProfileForScope(getPersonalStorageScope(), true);
}

export function loadGuestCompletedProfile(): StudentProfile | null {
  return loadCompletedProfileForScope('personal', false);
}

export function saveCompletedPersonalProfile(
  profile: StudentProfile,
): { profile: StudentProfile; persistedToStorage: boolean } {
  const { scope, draftKey, completedKey } = getScopedPersonalKeys();
  const completedProfile: StudentProfile = {
    ...profile,
    mode: 'personal',
    completed: true,
    updatedAt: new Date().toISOString(),
  };

  memoryCompletedByScope.set(scope, completedProfile);
  memoryActiveMode = 'personal';

  const draftPayload: OnboardingDraftState = {
    profile: completedProfile,
    currentStepIndex: TOTAL_ONBOARDING_STEPS - 1,
    inSummary: true,
    editingFromSummary: false,
  };
  memoryDraftByScope.set(scope, draftPayload);

  const savedCompleted = writeStorageItem(completedKey, JSON.stringify(completedProfile));
  const savedDraft = writeStorageItem(draftKey, JSON.stringify(draftPayload));
  const savedMode = writeStorageItem(STORAGE_KEYS.activeMode, 'personal');

  notifyProfileSessionChange();

  return {
    profile: completedProfile,
    persistedToStorage: savedCompleted && savedDraft && savedMode,
  };
}

export function hydrateRegisteredAccountProfile(
  userId: string,
  profile: StudentProfile | null,
): void {
  const { scope, draftKey, completedKey } = getScopedPersonalKeys(`account.${userId}`);
  if (!profile) {
    memoryDraftByScope.delete(scope);
    memoryCompletedByScope.delete(scope);
    removeStorageItem(draftKey);
    removeStorageItem(completedKey);
    notifyProfileSessionChange();
    return;
  }

  const normalizedProfile: StudentProfile = {
    ...profile,
    mode: 'personal',
    completed: true,
  };
  const draftPayload: OnboardingDraftState = {
    profile: normalizedProfile,
    currentStepIndex: TOTAL_ONBOARDING_STEPS - 1,
    inSummary: true,
    editingFromSummary: false,
  };
  memoryCompletedByScope.set(scope, normalizedProfile);
  memoryDraftByScope.set(scope, draftPayload);
  writeStorageItem(completedKey, JSON.stringify(normalizedProfile));
  writeStorageItem(draftKey, JSON.stringify(draftPayload));
  notifyProfileSessionChange();
}

export function clearRegisteredLocalProfile(userId: string): void {
  const { scope, draftKey, completedKey } = getScopedPersonalKeys(`account.${userId}`);
  memoryDraftByScope.delete(scope);
  memoryCompletedByScope.delete(scope);
  removeStorageItem(draftKey);
  removeStorageItem(completedKey);
  notifyProfileSessionChange();
}

export function selectDemoProfileSession(
  demoId: string,
): { profile: StudentProfile; persistedToStorage: boolean } | null {
  const entry = getDemoProfileById(demoId);
  if (!entry) return null;

  memoryDemoId = entry.id;
  memoryActiveMode = 'demo';

  // Demo mode state is stored strictly separately from personal onboarding draft & completed profile.
  const savedDemoId = writeStorageItem(STORAGE_KEYS.demoProfileId, entry.id);
  const savedMode = writeStorageItem(STORAGE_KEYS.activeMode, 'demo');

  notifyProfileSessionChange();

  return {
    profile: entry.profile,
    persistedToStorage: savedDemoId && savedMode,
  };
}

export function activatePersonalSession(): PersistenceResult {
  memoryActiveMode = 'personal';
  const persistedToStorage = writeStorageItem(STORAGE_KEYS.activeMode, 'personal');
  notifyProfileSessionChange();
  return { persistedToStorage };
}

export interface ActiveDashboardSession {
  mode: ProfileMode;
  accessMode: 'guest' | 'demo' | 'registered';
  accountUserId: string | null;
  accountUserName: string | null;
  profile: StudentProfile | null;
  demoPersonaTitle: string | null;
  hasPersonalProfile: boolean;
  storageAvailable: boolean;
}

function isStorageAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.storageProbe, '1');
    window.localStorage.removeItem(STORAGE_KEYS.storageProbe);
    return true;
  } catch {
    return false;
  }
}

function resolveStoredProfileMode(): ProfileMode | null {
  const storedMode = readStorageItem(STORAGE_KEYS.activeMode);
  if (storedMode === 'demo' || storedMode === 'personal') return storedMode;
  return memoryActiveMode;
}

export function loadActiveDashboardSession(): ActiveDashboardSession {
  const personal = loadCompletedPersonalProfile();
  const registeredUser = getActiveRegisteredUser();
  const resolvedMode = resolveStoredProfileMode();
  const demoId = readStorageItem(STORAGE_KEYS.demoProfileId) ?? memoryDemoId;
  const demoEntry = getDemoProfileById(demoId);
  const storageAvailable = isStorageAvailable();

  const activeDemo =
    resolvedMode === 'demo' || (resolvedMode === null && !personal)
      ? demoEntry
      : null;

  return {
    mode: activeDemo ? 'demo' : 'personal',
    accessMode: activeDemo ? 'demo' : getAccessModeKind('personal'),
    accountUserId: activeDemo ? null : registeredUser?.id ?? null,
    accountUserName: registeredUser?.name ?? null,
    profile: activeDemo ? activeDemo.profile : personal,
    demoPersonaTitle: activeDemo ? activeDemo.personaTitle : null,
    hasPersonalProfile: Boolean(personal),
    storageAvailable,
  };
}
