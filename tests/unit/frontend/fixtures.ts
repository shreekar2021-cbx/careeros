import { getDemoProfileById } from '../../../src/data/demoProfiles';
import { getDemoSamplePlan } from '../../../src/data/demoSamplePlans';
import { computeClientProfileFingerprint } from '../../../src/storage/careerIntelligenceStorage';
import type { StudentProfile } from '../../../src/types/studentProfile';

export function personalProfile(): StudentProfile {
  const entry = getDemoProfileById('demo-engineering');
  if (!entry) throw new Error('Engineering fixture is missing.');
  return structuredClone({ ...entry.profile, id: 'personal-student', mode: 'personal' as const });
}

export function planFor(profile: StudentProfile, careerId?: string) {
  const result = getDemoSamplePlan('demo-engineering', computeClientProfileFingerprint(profile), careerId);
  if (!result) throw new Error('Career fixture is missing.');
  return result.plan;
}
