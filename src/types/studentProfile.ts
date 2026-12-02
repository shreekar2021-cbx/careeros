export type EducationLevel =
  | 'school'
  | 'intermediate'
  | 'diploma'
  | 'undergraduate'
  | 'postgraduate'
  | 'graduated'
  | 'other';

export type DisciplineCategory =
  | 'engineering'
  | 'medicine'
  | 'commerce'
  | 'law'
  | 'business'
  | 'science'
  | 'humanities'
  | 'design'
  | 'other';

export type CareerClarity =
  | 'specific_goal'
  | 'few_ideas'
  | 'explore_options'
  | 'completely_undecided';

export type LearningTimeOption =
  | '15_30_min_day'
  | '1_hour_day'
  | '2_3_hours_day'
  | 'weekends_only'
  | 'full_time';

export type ProfileMode = 'personal' | 'demo';

export interface AcademicDisciplineSelection {
  category: DisciplineCategory | null;
  label: string;
  customInput: string;
}

export interface InterestsSelection {
  selected: string[];
  custom: string[];
}

export interface SkillsSelection {
  isBeginner: boolean;
  selected: string[];
  description: string;
}

export interface CareerAspirationsSelection {
  clarity: CareerClarity | null;
  targetRole: string;
  candidateIdeas: string;
  explorationFocus: string;
}

export interface CareerPrioritiesSelection {
  selected: string[];
  custom: string[];
}

export interface StudentProfile {
  id: string;
  mode: ProfileMode;
  schemaVersion: 1;
  educationLevel: EducationLevel | null;
  educationCustom: string;
  academicDiscipline: AcademicDisciplineSelection;
  academicStage: string | null;
  interests: InterestsSelection;
  skills: SkillsSelection;
  careerAspirations: CareerAspirationsSelection;
  learningTime: LearningTimeOption | null;
  careerPriorities: CareerPrioritiesSelection;
  completed: boolean;
  updatedAt: string;
}

export interface OnboardingDraftState {
  profile: StudentProfile;
  currentStepIndex: number;
  inSummary: boolean;
  editingFromSummary: boolean;
}
