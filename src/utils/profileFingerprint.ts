import type { StudentProfile } from '../types/studentProfile.js';

const FNV_32_OFFSET_BASIS = 2166136261;
const FNV_32_PRIME = 16777619;

export function computeProfileFingerprint(profile: StudentProfile): string {
  const { academicDiscipline, skills, careerAspirations } = profile;
  // Use the original onboarding and API field order even after a JSONB round trip.
  const canonical = JSON.stringify({
    educationLevel: profile.educationLevel,
    educationCustom: profile.educationCustom.trim(),
    discipline: {
      category: academicDiscipline.category,
      label: academicDiscipline.label,
      customInput: academicDiscipline.customInput,
    },
    stage: profile.academicStage,
    interests: [...profile.interests.selected, ...profile.interests.custom],
    skills: {
      isBeginner: skills.isBeginner,
      selected: skills.selected,
      description: skills.description,
    },
    aspirations: {
      clarity: careerAspirations.clarity,
      targetRole: careerAspirations.targetRole,
      candidateIdeas: careerAspirations.candidateIdeas,
      explorationFocus: careerAspirations.explorationFocus,
    },
    learningTime: profile.learningTime,
    priorities: [
      ...profile.careerPriorities.selected,
      ...profile.careerPriorities.custom,
    ],
  });

  let hash = FNV_32_OFFSET_BASIS;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, FNV_32_PRIME);
  }
  return (hash >>> 0).toString(36);
}
