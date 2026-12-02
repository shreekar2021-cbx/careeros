import { getDemoProfileById } from '../data/demoProfiles';
import { getDisciplineChoices } from '../data/onboardingConfig';
import {
  getAccessModeKind,
  getActiveRegisteredUser,
  getPersonalStorageScope,
} from './accountScope';
import type {
  CareerClarity,
  DisciplineCategory,
  EducationLevel,
  LearningTimeOption,
  OnboardingDraftState,
  ProfileMode,
  StudentProfile,
} from '../types/studentProfile';
import {
  TOTAL_ONBOARDING_STEPS,
  findFirstInvalidStep,
} from '../utils/profileValidation';

const STORAGE_KEYS = {
  activeMode: 'careeros.v1.activeMode',
  demoProfileId: 'careeros.v1.demo.selectedId',
} as const;

function getScopedPersonalKeys(scope = getPersonalStorageScope()) {
  return {
    scope,
    draftKey: `careeros.v1.${scope}.draft`,
    completedKey: `careeros.v1.${scope}.completed`,
  };
}

const VALID_EDUCATION_LEVELS = new Set<EducationLevel>([
  'school',
  'intermediate',
  'diploma',
  'undergraduate',
  'postgraduate',
  'graduated',
  'other',
]);

const VALID_DISCIPLINE_CATEGORIES = new Set<DisciplineCategory>([
  'engineering',
  'medicine',
  'commerce',
  'law',
  'business',
  'science',
  'humanities',
  'design',
  'other',
]);

const VALID_CAREER_CLARITIES = new Set<CareerClarity>([
  'specific_goal',
  'few_ideas',
  'explore_options',
  'completely_undecided',
]);

const VALID_LEARNING_TIMES = new Set<LearningTimeOption>([
  '15_30_min_day',
  '1_hour_day',
  '2_3_hours_day',
  'weekends_only',
  'full_time',
]);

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

function notifySessionListeners(): void {
  notifyProfileSessionChange();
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

export function createEmptyPersonalProfile(): StudentProfile {
  return {
    id: 'personal-student',
    mode: 'personal',
    schemaVersion: 1,
    educationLevel: null,
    educationCustom: '',
    academicDiscipline: {
      category: null,
      label: '',
      customInput: '',
    },
    academicStage: null,
    interests: {
      selected: [],
      custom: [],
    },
    skills: {
      isBeginner: false,
      selected: [],
      description: '',
    },
    careerAspirations: {
      clarity: null,
      targetRole: '',
      candidateIdeas: '',
      explorationFocus: '',
    },
    learningTime: null,
    careerPriorities: {
      selected: [],
      custom: [],
    },
    completed: false,
    updatedAt: new Date().toISOString(),
  };
}

export function createInitialOnboardingDraft(): OnboardingDraftState {
  return {
    profile: createEmptyPersonalProfile(),
    currentStepIndex: 0,
    inSummary: false,
    editingFromSummary: false,
  };
}

function safeGetItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function safeParseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

function normalizeStudentProfile(raw: unknown): StudentProfile | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) {
    return null;
  }

  const base = createEmptyPersonalProfile();

  const educationLevel =
    typeof raw.educationLevel === 'string' &&
    VALID_EDUCATION_LEVELS.has(raw.educationLevel as EducationLevel)
      ? (raw.educationLevel as EducationLevel)
      : null;

  const rawDiscipline = isRecord(raw.academicDiscipline) ? raw.academicDiscipline : {};
  const disciplineCategory =
    typeof rawDiscipline.category === 'string' &&
    VALID_DISCIPLINE_CATEGORIES.has(rawDiscipline.category as DisciplineCategory)
      ? (rawDiscipline.category as DisciplineCategory)
      : null;
  const disciplineCustom =
    typeof rawDiscipline.customInput === 'string' ? rawDiscipline.customInput : '';
  const derivedDisciplineLabel = disciplineCategory
    ? getDisciplineChoices(educationLevel).find(
        (choice) => choice.category === disciplineCategory,
      )?.label ?? ''
    : '';

  const rawInterests = isRecord(raw.interests) ? raw.interests : {};
  const rawSkills = isRecord(raw.skills) ? raw.skills : {};
  const rawAspirations = isRecord(raw.careerAspirations) ? raw.careerAspirations : {};
  const rawPriorities = isRecord(raw.careerPriorities) ? raw.careerPriorities : {};

  const clarity =
    typeof rawAspirations.clarity === 'string' &&
    VALID_CAREER_CLARITIES.has(rawAspirations.clarity as CareerClarity)
      ? (rawAspirations.clarity as CareerClarity)
      : null;

  const learningTime =
    typeof raw.learningTime === 'string' &&
    VALID_LEARNING_TIMES.has(raw.learningTime as LearningTimeOption)
      ? (raw.learningTime as LearningTimeOption)
      : null;

  const academicStage =
    typeof raw.academicStage === 'string' && raw.academicStage.trim().length > 0
      ? raw.academicStage.trim()
      : null;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : base.id,
    mode: raw.mode === 'demo' ? 'demo' : 'personal',
    schemaVersion: 1,
    educationLevel,
    educationCustom:
      educationLevel === 'other' && typeof raw.educationCustom === 'string'
        ? raw.educationCustom
        : '',
    academicDiscipline: {
      category: disciplineCategory,
      label: derivedDisciplineLabel,
      customInput: disciplineCustom,
    },
    academicStage,
    interests: {
      selected: normalizeStringArray(rawInterests.selected),
      custom: normalizeStringArray(rawInterests.custom),
    },
    skills: {
      isBeginner: rawSkills.isBeginner === true,
      selected: normalizeStringArray(rawSkills.selected),
      description:
        typeof rawSkills.description === 'string' ? rawSkills.description : '',
    },
    careerAspirations: {
      clarity,
      targetRole:
        typeof rawAspirations.targetRole === 'string'
          ? rawAspirations.targetRole
          : '',
      candidateIdeas:
        typeof rawAspirations.candidateIdeas === 'string'
          ? rawAspirations.candidateIdeas
          : '',
      explorationFocus:
        typeof rawAspirations.explorationFocus === 'string'
          ? rawAspirations.explorationFocus
          : '',
    },
    learningTime,
    careerPriorities: {
      selected: normalizeStringArray(rawPriorities.selected),
      custom: normalizeStringArray(rawPriorities.custom),
    },
    completed: raw.completed === true,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : base.updatedAt,
  };
}

export function loadOnboardingDraft(): OnboardingDraftState {
  const { scope, draftKey } = getScopedPersonalKeys();
  const rawStored = safeParseJson(safeGetItem(draftKey));

  if (isRecord(rawStored) && rawStored.profile !== undefined) {
    const profile = normalizeStudentProfile(rawStored.profile);
    if (profile) {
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

      const normalizedDraft: OnboardingDraftState = {
        profile,
        currentStepIndex: stepIndex,
        inSummary: canEnterSummary,
        editingFromSummary:
          rawStored.editingFromSummary === true && !canEnterSummary,
      };
      memoryDraftByScope.set(scope, normalizedDraft);
      return normalizedDraft;
    }
  }

  const cachedMemoryDraft = memoryDraftByScope.get(scope);
  if (cachedMemoryDraft) {
    return cachedMemoryDraft;
  }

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

export function hasResumableProgress(draft: OnboardingDraftState): boolean {
  if (draft.inSummary || draft.currentStepIndex > 0) return true;
  const p = draft.profile;
  return Boolean(
    p.educationLevel ||
      p.academicDiscipline.category ||
      p.academicDiscipline.customInput.trim() ||
      p.academicStage ||
      p.interests.selected.length > 0 ||
      p.interests.custom.length > 0 ||
      p.skills.isBeginner ||
      p.skills.selected.length > 0 ||
      p.skills.description.trim() ||
      p.careerAspirations.clarity ||
      p.learningTime ||
      p.careerPriorities.selected.length > 0 ||
      p.careerPriorities.custom.length > 0,
  );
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
  const persistedToStorage = safeSetItem(draftKey, JSON.stringify(payload));
  return { persistedToStorage };
}

export function clearOnboardingDraft(): void {
  const { scope, draftKey } = getScopedPersonalKeys();
  memoryDraftByScope.delete(scope);
  safeRemoveItem(draftKey);
}

export function loadCompletedPersonalProfile(): StudentProfile | null {
  const { scope, completedKey } = getScopedPersonalKeys();
  const parsed = safeParseJson(safeGetItem(completedKey));
  if (parsed) {
    const profile = normalizeStudentProfile(parsed);
    if (profile && profile.completed && findFirstInvalidStep(profile) === null) {
      memoryCompletedByScope.set(scope, profile);
      return profile;
    }
  }
  const memoryProfile = memoryCompletedByScope.get(scope);
  return memoryProfile && memoryProfile.completed ? memoryProfile : null;
}

export function loadGuestCompletedProfile(): StudentProfile | null {
  const { scope, completedKey } = getScopedPersonalKeys('personal');
  const parsed = safeParseJson(safeGetItem(completedKey));
  if (parsed) {
    const profile = normalizeStudentProfile(parsed);
    if (profile && profile.completed && findFirstInvalidStep(profile) === null) {
      return profile;
    }
  }
  const memoryProfile = memoryCompletedByScope.get(scope);
  return memoryProfile && memoryProfile.completed ? memoryProfile : null;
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

  const savedCompleted = safeSetItem(
    completedKey,
    JSON.stringify(completedProfile),
  );
  const savedDraft = safeSetItem(draftKey, JSON.stringify(draftPayload));
  const savedMode = safeSetItem(STORAGE_KEYS.activeMode, 'personal');

  notifySessionListeners();

  return {
    profile: completedProfile,
    persistedToStorage: savedCompleted && savedDraft && savedMode,
  };
}

export function hydrateRegisteredAccountProfile(
  userId: string,
  profile: StudentProfile | null,
): void {
  const { scope, draftKey, completedKey } = getScopedPersonalKeys(
    `account.${userId}`,
  );
  if (!profile) {
    memoryDraftByScope.delete(scope);
    memoryCompletedByScope.delete(scope);
    safeRemoveItem(draftKey);
    safeRemoveItem(completedKey);
    notifySessionListeners();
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
  safeSetItem(completedKey, JSON.stringify(normalizedProfile));
  safeSetItem(draftKey, JSON.stringify(draftPayload));
  notifySessionListeners();
}

export function clearRegisteredLocalProfile(userId: string): void {
  const { scope, draftKey, completedKey } = getScopedPersonalKeys(
    `account.${userId}`,
  );
  memoryDraftByScope.delete(scope);
  memoryCompletedByScope.delete(scope);
  safeRemoveItem(draftKey);
  safeRemoveItem(completedKey);
  notifySessionListeners();
}

export function selectDemoProfileSession(
  demoId: string,
): { profile: StudentProfile; persistedToStorage: boolean } | null {
  const entry = getDemoProfileById(demoId);
  if (!entry) return null;

  memoryDemoId = entry.id;
  memoryActiveMode = 'demo';

  // Demo mode state is stored strictly separately from personal onboarding draft & completed profile
  const savedDemoId = safeSetItem(STORAGE_KEYS.demoProfileId, entry.id);
  const savedMode = safeSetItem(STORAGE_KEYS.activeMode, 'demo');

  notifySessionListeners();

  return {
    profile: entry.profile,
    persistedToStorage: savedDemoId && savedMode,
  };
}

export function activatePersonalSession(): PersistenceResult {
  memoryActiveMode = 'personal';
  const persistedToStorage = safeSetItem(STORAGE_KEYS.activeMode, 'personal');
  notifySessionListeners();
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
    const probeKey = 'careeros.v1.storage_probe';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

export function loadActiveDashboardSession(): ActiveDashboardSession {
  const personal = loadCompletedPersonalProfile();
  const registeredUser = getActiveRegisteredUser();
  const storedMode = safeGetItem(STORAGE_KEYS.activeMode);
  const resolvedMode: ProfileMode | null =
    storedMode === 'demo' || storedMode === 'personal'
      ? storedMode
      : memoryActiveMode;
  const demoId = safeGetItem(STORAGE_KEYS.demoProfileId) ?? memoryDemoId;
  const demoEntry = getDemoProfileById(demoId);
  const storageAvailable = isStorageAvailable();

  if (resolvedMode === 'demo' && demoEntry) {
    return {
      mode: 'demo',
      accessMode: 'demo',
      accountUserId: null,
      accountUserName: registeredUser?.name ?? null,
      profile: demoEntry.profile,
      demoPersonaTitle: demoEntry.personaTitle,
      hasPersonalProfile: Boolean(personal),
      storageAvailable,
    };
  }

  if (resolvedMode === 'personal') {
    return {
      mode: 'personal',
      accessMode: getAccessModeKind('personal'),
      accountUserId: registeredUser?.id ?? null,
      accountUserName: registeredUser?.name ?? null,
      profile: personal,
      demoPersonaTitle: null,
      hasPersonalProfile: Boolean(personal),
      storageAvailable,
    };
  }

  // Only fall back when activeMode has never been set
  if (personal) {
    return {
      mode: 'personal',
      accessMode: getAccessModeKind('personal'),
      accountUserId: registeredUser?.id ?? null,
      accountUserName: registeredUser?.name ?? null,
      profile: personal,
      demoPersonaTitle: null,
      hasPersonalProfile: true,
      storageAvailable,
    };
  }

  if (demoEntry) {
    return {
      mode: 'demo',
      accessMode: 'demo',
      accountUserId: null,
      accountUserName: registeredUser?.name ?? null,
      profile: demoEntry.profile,
      demoPersonaTitle: demoEntry.personaTitle,
      hasPersonalProfile: false,
      storageAvailable,
    };
  }

  return {
    mode: 'personal',
    accessMode: getAccessModeKind('personal'),
    accountUserId: registeredUser?.id ?? null,
    accountUserName: registeredUser?.name ?? null,
    profile: null,
    demoPersonaTitle: null,
    hasPersonalProfile: false,
    storageAvailable,
  };
}
