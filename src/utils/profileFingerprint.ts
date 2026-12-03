import type { StudentProfile } from '../types/studentProfile.js';

const FNV_32_OFFSET_BASIS = 2166136261;
const FNV_32_PRIME = 16777619;

export function computeProfileFingerprint(profile: StudentProfile): string {
  // Persisted plans depend on this field order and hashing of UTF-16 code units.
  const canonical = JSON.stringify({
    educationLevel: profile.educationLevel,
    educationCustom: profile.educationCustom.trim(),
    discipline: profile.academicDiscipline,
    stage: profile.academicStage,
    interests: [...profile.interests.selected, ...profile.interests.custom],
    skills: profile.skills,
    aspirations: profile.careerAspirations,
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
