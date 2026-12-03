import { getDisciplineChoices } from '../data/onboardingConfig';
import type {
  CareerClarity,
  DisciplineCategory,
  EducationLevel,
  LearningTimeOption,
  OnboardingDraftState,
  StudentProfile,
} from '../types/studentProfile';
import { isPlainRecord, parseEnumMember } from './safeStorage';

const EDUCATION_LEVEL_VALUES: readonly EducationLevel[] = [
  'school',
  'intermediate',
  'diploma',
  'undergraduate',
  'postgraduate',
  'graduated',
  'other',
];

const DISCIPLINE_CATEGORY_VALUES: readonly DisciplineCategory[] = [
  'engineering',
  'medicine',
  'commerce',
  'law',
  'business',
  'science',
  'humanities',
  'design',
  'other',
];

const CAREER_CLARITY_VALUES: readonly CareerClarity[] = [
  'specific_goal',
  'few_ideas',
  'explore_options',
  'completely_undecided',
];

const LEARNING_TIME_VALUES: readonly LearningTimeOption[] = [
  '15_30_min_day',
  '1_hour_day',
  '2_3_hours_day',
  'weekends_only',
  'full_time',
];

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

function readStringOrEmpty(record: Record<string, unknown>, key: string): string {
  const val = record[key];
  return typeof val === 'string' ? val : '';
}

function normalizeAcademicDiscipline(
  rawValue: unknown,
  educationLevel: EducationLevel | null,
): StudentProfile['academicDiscipline'] {
  const rawDiscipline = isPlainRecord(rawValue) ? rawValue : {};
  const category = parseEnumMember(rawDiscipline.category, DISCIPLINE_CATEGORY_VALUES);
  const label = category
    ? getDisciplineChoices(educationLevel).find((choice) => choice.category === category)?.label ?? ''
    : '';

  return {
    category,
    label,
    customInput: readStringOrEmpty(rawDiscipline, 'customInput'),
  };
}

function normalizeCareerAspirations(rawValue: unknown): StudentProfile['careerAspirations'] {
  const rawAspirations = isPlainRecord(rawValue) ? rawValue : {};
  return {
    clarity: parseEnumMember(rawAspirations.clarity, CAREER_CLARITY_VALUES),
    targetRole: readStringOrEmpty(rawAspirations, 'targetRole'),
    candidateIdeas: readStringOrEmpty(rawAspirations, 'candidateIdeas'),
    explorationFocus: readStringOrEmpty(rawAspirations, 'explorationFocus'),
  };
}

function normalizeTagPair(rawValue: unknown): { selected: string[]; custom: string[] } {
  const raw = isPlainRecord(rawValue) ? rawValue : {};
  return {
    selected: normalizeStringArray(raw.selected),
    custom: normalizeStringArray(raw.custom),
  };
}

export function normalizeStudentProfile(raw: unknown): StudentProfile | null {
  if (!isPlainRecord(raw)) return null;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) return null;

  const base = createEmptyPersonalProfile();
  const educationLevel = parseEnumMember(raw.educationLevel, EDUCATION_LEVEL_VALUES);
  const rawSkills = isPlainRecord(raw.skills) ? raw.skills : {};
  const rawStage = typeof raw.academicStage === 'string' ? raw.academicStage.trim() : '';
  const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
  const rawUpdatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt.trim() : '';

  return {
    id: rawId ? readStringOrEmpty(raw, 'id') : base.id,
    mode: raw.mode === 'demo' ? 'demo' : 'personal',
    schemaVersion: 1,
    educationLevel,
    educationCustom: educationLevel === 'other' ? readStringOrEmpty(raw, 'educationCustom') : '',
    academicDiscipline: normalizeAcademicDiscipline(raw.academicDiscipline, educationLevel),
    academicStage: rawStage || null,
    interests: normalizeTagPair(raw.interests),
    skills: {
      isBeginner: rawSkills.isBeginner === true,
      selected: normalizeStringArray(rawSkills.selected),
      description: readStringOrEmpty(rawSkills, 'description'),
    },
    careerAspirations: normalizeCareerAspirations(raw.careerAspirations),
    learningTime: parseEnumMember(raw.learningTime, LEARNING_TIME_VALUES),
    careerPriorities: normalizeTagPair(raw.careerPriorities),
    completed: raw.completed === true,
    updatedAt: rawUpdatedAt ? readStringOrEmpty(raw, 'updatedAt') : base.updatedAt,
  };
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
