import {
  CAREER_PRIORITY_OPTIONS,
  INTEREST_SUGGESTIONS,
  getSkillSuggestions,
} from '../../data/onboardingConfig';
import type { OnboardingDraftState, StudentProfile } from '../../types/studentProfile';
import { addCanonicalCombinedTag, addCanonicalSplitTag } from '../../utils/profileTransitions';
import { TOTAL_ONBOARDING_STEPS, findFirstInvalidStep } from '../../utils/profileValidation';

export interface PendingCustomInputs {
  interest: string;
  skill: string;
  priority: string;
}

export interface OnboardingStepProps {
  stepIndex: number;
  profile: StudentProfile;
  pendingInputs: PendingCustomInputs;
  validationError: string | null;
  onChangeProfile: (updater: (prev: StudentProfile) => StudentProfile) => void;
  onChangePendingInput: (field: keyof PendingCustomInputs, value: string) => void;
  onRequestAdvance: () => void;
}

export const EMPTY_PENDING_INPUTS: PendingCustomInputs = {
  interest: '',
  skill: '',
  priority: '',
};

export const ACADEMIC_STAGE_STEP_INDEX = 2;
export const MAX_CUSTOM_TAG_LENGTH = 60;
export const MAX_FOLLOWUP_TEXT_LENGTH = 100;
export const MAX_TARGET_ROLE_LENGTH = 120;
export const MAX_ASPIRATION_TEXT_LENGTH = 160;
export const MAX_SKILLS_DESCRIPTION_LENGTH = 280;

export function commitPendingInterest(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const result = addCanonicalSplitTag(
    prev.interests.selected,
    prev.interests.custom,
    INTEREST_SUGGESTIONS,
    rawValue,
  );
  if (!result.changed) return { profile: prev, committed: false };
  return {
    profile: {
      ...prev,
      interests: {
        selected: result.selected,
        custom: result.custom,
      },
    },
    committed: true,
  };
}

export function commitPendingSkill(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const suggestions = getSkillSuggestions(prev.academicDiscipline.category);
  const result = addCanonicalCombinedTag(prev.skills.selected, suggestions, rawValue);
  if (!result.changed && !rawValue.trim()) {
    return { profile: prev, committed: false };
  }
  return {
    profile: {
      ...prev,
      skills: {
        ...prev.skills,
        isBeginner: false,
        selected: result.selected,
      },
    },
    committed: true,
  };
}

export function commitPendingPriority(
  prev: StudentProfile,
  rawValue: string,
): { profile: StudentProfile; committed: boolean } {
  const result = addCanonicalSplitTag(
    prev.careerPriorities.selected,
    prev.careerPriorities.custom,
    CAREER_PRIORITY_OPTIONS,
    rawValue,
  );
  if (!result.changed) return { profile: prev, committed: false };
  return {
    profile: {
      ...prev,
      careerPriorities: {
        selected: result.selected,
        custom: result.custom,
      },
    },
    committed: true,
  };
}

const STEP_PENDING_COMMITTERS: Partial<
  Record<
    number,
    {
      field: keyof PendingCustomInputs;
      commit: (prev: StudentProfile, rawValue: string) => { profile: StudentProfile; committed: boolean };
    }
  >
> = {
  3: { field: 'interest', commit: commitPendingInterest },
  4: { field: 'skill', commit: commitPendingSkill },
  7: { field: 'priority', commit: commitPendingPriority },
};

export function commitPendingForStep(
  stepIndex: number,
  profile: StudentProfile,
  pendingInputs: PendingCustomInputs,
): { profile: StudentProfile; clearedField: keyof PendingCustomInputs | null } {
  const entry = STEP_PENDING_COMMITTERS[stepIndex];
  if (!entry) return { profile, clearedField: null };

  const rawValue = pendingInputs[entry.field];
  if (!rawValue.trim()) return { profile, clearedField: null };

  const result = entry.commit(profile, rawValue);
  return { profile: result.profile, clearedField: entry.field };
}

export function computeAdvanceDraft(
  draft: OnboardingDraftState,
  committedProfile: StudentProfile,
): OnboardingDraftState {
  if (draft.editingFromSummary) {
    const nextInvalid = findFirstInvalidStep(committedProfile);
    if (nextInvalid === null) {
      return {
        ...draft,
        profile: committedProfile,
        inSummary: true,
        editingFromSummary: false,
      };
    }
    return {
      ...draft,
      profile: committedProfile,
      currentStepIndex: nextInvalid,
      inSummary: false,
    };
  }

  if (draft.currentStepIndex >= TOTAL_ONBOARDING_STEPS - 1) {
    return {
      ...draft,
      profile: committedProfile,
      inSummary: true,
      editingFromSummary: false,
    };
  }

  return {
    ...draft,
    profile: committedProfile,
    currentStepIndex: draft.currentStepIndex + 1,
  };
}

export function computeBackDraft(
  draft: OnboardingDraftState,
): { nextDraft: OnboardingDraftState; exitToHome: boolean } {
  if (draft.editingFromSummary) {
    const nextInvalid = findFirstInvalidStep(draft.profile);
    if (nextInvalid === null) {
      return {
        nextDraft: { ...draft, inSummary: true, editingFromSummary: false },
        exitToHome: false,
      };
    }
    return {
      nextDraft: { ...draft, currentStepIndex: nextInvalid, inSummary: false },
      exitToHome: false,
    };
  }

  if (draft.currentStepIndex === 0) {
    return { nextDraft: draft, exitToHome: true };
  }

  return {
    nextDraft: {
      ...draft,
      currentStepIndex: draft.currentStepIndex - 1,
      inSummary: false,
    },
    exitToHome: false,
  };
}

export function computeSkipOptionalDraft(
  draft: OnboardingDraftState,
): OnboardingDraftState | null {
  if (
    draft.currentStepIndex !== ACADEMIC_STAGE_STEP_INDEX ||
    draft.profile.educationLevel !== 'other'
  ) {
    return null;
  }

  const nextProfile: StudentProfile = {
    ...draft.profile,
    academicStage: null,
  };
  const returnToSummary =
    draft.editingFromSummary && findFirstInvalidStep(nextProfile) === null;

  return {
    ...draft,
    profile: nextProfile,
    currentStepIndex: returnToSummary ? draft.currentStepIndex : ACADEMIC_STAGE_STEP_INDEX + 1,
    inSummary: returnToSummary,
    editingFromSummary: returnToSummary ? false : draft.editingFromSummary,
  };
}
