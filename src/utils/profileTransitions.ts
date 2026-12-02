import {
  getAcademicStageOptions,
  getDisciplineChoices,
} from '../data/onboardingConfig';
import type { EducationLevel, StudentProfile } from '../types/studentProfile';

/**
 * Single domain transition for Q1 education level changes (shared across radio clicks
 * and numeric keyboard shortcuts) so dependent stage and discipline labels remain consistent.
 */
export function applyEducationLevelChange(
  prev: StudentProfile,
  nextLevel: EducationLevel,
): StudentProfile {
  const nextStages = getAcademicStageOptions(nextLevel);
  const stageStillValid = nextStages.some((item) => item.value === prev.academicStage);
  const nextDisciplines = getDisciplineChoices(nextLevel);
  const matchedDiscipline = nextDisciplines.find(
    (choice) => choice.category === prev.academicDiscipline.category,
  );

  return {
    ...prev,
    educationLevel: nextLevel,
    educationCustom: nextLevel === 'other' ? prev.educationCustom : '',
    academicStage: stageStillValid ? prev.academicStage : null,
    academicDiscipline: {
      ...prev.academicDiscipline,
      label: matchedDiscipline ? matchedDiscipline.label : '',
    },
  };
}

export function toggleTagCaseInsensitive(list: string[], value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return list;
  const lower = trimmed.toLowerCase();
  const exists = list.some((entry) => entry.toLowerCase() === lower);
  if (exists) {
    return list.filter((entry) => entry.toLowerCase() !== lower);
  }
  return [...list, trimmed];
}

export function addCanonicalSplitTag(
  selected: string[],
  custom: string[],
  suggestions: readonly string[],
  rawValue: string,
): { selected: string[]; custom: string[]; changed: boolean } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { selected, custom, changed: false };
  }

  const lower = trimmed.toLowerCase();
  const matchedSuggestion = suggestions.find((item) => item.toLowerCase() === lower);
  if (matchedSuggestion) {
    const alreadySelected = selected.some((item) => item.toLowerCase() === lower);
    if (alreadySelected) {
      return { selected, custom, changed: false };
    }
    return {
      selected: [...selected, matchedSuggestion],
      custom,
      changed: true,
    };
  }

  const alreadyCustom = custom.some((item) => item.toLowerCase() === lower);
  if (alreadyCustom) {
    return { selected, custom, changed: false };
  }

  return {
    selected,
    custom: [...custom, trimmed],
    changed: true,
  };
}

export function addCanonicalCombinedTag(
  selected: string[],
  suggestions: readonly string[],
  rawValue: string,
): { selected: string[]; changed: boolean } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { selected, changed: false };
  }

  const lower = trimmed.toLowerCase();
  const canonical =
    suggestions.find((item) => item.toLowerCase() === lower) ?? trimmed;
  const exists = selected.some((item) => item.toLowerCase() === lower);
  if (exists) {
    return { selected, changed: false };
  }

  return {
    selected: [...selected, canonical],
    changed: true,
  };
}
