import { getAcademicStageOptions } from '../data/onboardingConfig';
import type { StudentProfile } from '../types/studentProfile';

export const TOTAL_ONBOARDING_STEPS = 8;

type StepValidator = (profile: StudentProfile) => string | null;

function hasNonEmptyEntries(items: string[]): boolean {
  return items.some((item) => item.trim().length > 0);
}

const validateEducationStep: StepValidator = (profile) =>
  profile.educationLevel ? null : 'Select your current education level to continue.';

const validateDisciplineStep: StepValidator = (profile) => {
  const hasCategory = Boolean(profile.academicDiscipline.category);
  const hasCustom = profile.academicDiscipline.customInput.trim().length > 0;
  return hasCategory || hasCustom
    ? null
    : 'Select an academic discipline or specify your field below.';
};

const validateAcademicStageStep: StepValidator = (profile) => {
  if (profile.educationLevel === 'other') return null;
  const validStages = getAcademicStageOptions(profile.educationLevel);
  return validStages.some((item) => item.value === profile.academicStage)
    ? null
    : 'Select where you currently are in your academic journey.';
};

const validateInterestsStep: StepValidator = (profile) =>
  hasNonEmptyEntries(profile.interests.selected) || hasNonEmptyEntries(profile.interests.custom)
    ? null
    : 'Choose at least one interest or add a custom interest.';

const validateSkillsStep: StepValidator = (profile) =>
  profile.skills.isBeginner ||
  hasNonEmptyEntries(profile.skills.selected) ||
  profile.skills.description.trim().length > 0
    ? null
    : 'Select your existing skills, describe them briefly, or choose complete beginner.';

const validateAspirationsStep: StepValidator = (profile) => {
  const { clarity, targetRole, candidateIdeas } = profile.careerAspirations;
  if (!clarity) {
    return 'Select the option that best matches your current career clarity.';
  }
  if (clarity === 'specific_goal' && targetRole.trim().length === 0) {
    return 'Enter the specific career goal or role you have in mind.';
  }
  if (clarity === 'few_ideas' && candidateIdeas.trim().length === 0) {
    return 'List the career ideas or directions you are considering.';
  }
  return null;
};

const validateLearningTimeStep: StepValidator = (profile) =>
  profile.learningTime
    ? null
    : 'Select how much time you can realistically dedicate to learning.';

const validatePrioritiesStep: StepValidator = (profile) =>
  hasNonEmptyEntries(profile.careerPriorities.selected) ||
  hasNonEmptyEntries(profile.careerPriorities.custom)
    ? null
    : 'Choose at least one career priority or add your own.';

const STEP_VALIDATORS: readonly StepValidator[] = [
  validateEducationStep,
  validateDisciplineStep,
  validateAcademicStageStep,
  validateInterestsStep,
  validateSkillsStep,
  validateAspirationsStep,
  validateLearningTimeStep,
  validatePrioritiesStep,
];

export function validateStep(stepIndex: number, profile: StudentProfile): string | null {
  const validator = STEP_VALIDATORS[stepIndex];
  return validator ? validator(profile) : null;
}

export function findFirstInvalidStep(profile: StudentProfile): number | null {
  for (let i = 0; i < TOTAL_ONBOARDING_STEPS; i++) {
    if (validateStep(i, profile) !== null) {
      return i;
    }
  }
  return null;
}

export function getAllInterests(profile: StudentProfile): string[] {
  return [...profile.interests.selected, ...profile.interests.custom]
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getAllPriorities(profile: StudentProfile): string[] {
  return [...profile.careerPriorities.selected, ...profile.careerPriorities.custom]
    .map((item) => item.trim())
    .filter(Boolean);
}
