import { getAcademicStageOptions } from '../data/onboardingConfig';
import type { StudentProfile } from '../types/studentProfile';

export const TOTAL_ONBOARDING_STEPS = 8;

function hasNonEmptyEntries(items: string[]): boolean {
  return items.some((item) => item.trim().length > 0);
}

export function validateStep(stepIndex: number, profile: StudentProfile): string | null {
  switch (stepIndex) {
    case 0:
      return profile.educationLevel
        ? null
        : 'Select your current education level to continue.';

    case 1: {
      const hasCategory = Boolean(profile.academicDiscipline.category);
      const hasCustom = profile.academicDiscipline.customInput.trim().length > 0;
      return hasCategory || hasCustom
        ? null
        : 'Select an academic discipline or specify your field below.';
    }

    case 2: {
      if (profile.educationLevel === 'other') {
        return null;
      }
      const validStages = getAcademicStageOptions(profile.educationLevel);
      const isMatch = validStages.some((item) => item.value === profile.academicStage);
      return isMatch ? null : 'Select where you currently are in your academic journey.';
    }

    case 3: {
      const hasInterest =
        hasNonEmptyEntries(profile.interests.selected) ||
        hasNonEmptyEntries(profile.interests.custom);
      return hasInterest
        ? null
        : 'Choose at least one interest or add a custom interest.';
    }

    case 4: {
      const hasSkills =
        profile.skills.isBeginner ||
        hasNonEmptyEntries(profile.skills.selected) ||
        profile.skills.description.trim().length > 0;
      return hasSkills
        ? null
        : 'Select your existing skills, describe them briefly, or choose complete beginner.';
    }

    case 5: {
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
    }

    case 6:
      return profile.learningTime
        ? null
        : 'Select how much time you can realistically dedicate to learning.';

    case 7: {
      const hasPriority =
        hasNonEmptyEntries(profile.careerPriorities.selected) ||
        hasNonEmptyEntries(profile.careerPriorities.custom);
      return hasPriority
        ? null
        : 'Choose at least one career priority or add your own.';
    }

    default:
      return null;
  }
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
