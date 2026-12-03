import { expect, test } from 'vitest';
import { DEMO_PROFILES } from '../../src/data/demoProfiles';
import type { StudentProfile } from '../../src/types/studentProfile';
import { computeProfileFingerprint } from '../../src/utils/profileFingerprint';
import { fixtureProfile, profileFromJsonb } from '../fixtures/serverFixtures';

// Captured from both original implementations at baseline-96.39.
const originalDemoFingerprints = {
  'demo-engineering': '1lj9jrn',
  'demo-commerce': 'cj86hq',
  'demo-medical': '1yod9qu',
};

test.each(DEMO_PROFILES)('preserves the original fingerprint for $id', ({ id, profile }) => {
  expect(computeProfileFingerprint(profile)).toBe(originalDemoFingerprints[id]);
});

test('preserves the original fingerprint for a personal profile', () => {
  expect(computeProfileFingerprint(fixtureProfile)).toBe('1yc5gzt');
});

test('keeps the original server fingerprint after a PostgreSQL JSONB round trip', () => {
  const restored = profileFromJsonb(fixtureProfile);
  expect(Object.keys(restored.skills)).not.toEqual(Object.keys(fixtureProfile.skills));
  expect(computeProfileFingerprint(restored)).toBe('1yc5gzt');
});

test('ignores nested insertion order in all three objects used by the fingerprint', () => {
  const reordered = profileFromJsonb(fixtureProfile);
  const { clarity, targetRole, candidateIdeas, explorationFocus } = reordered.careerAspirations;
  expect(computeProfileFingerprint({
    ...reordered,
    careerAspirations: { explorationFocus, candidateIdeas, targetRole, clarity },
  })).toBe('1yc5gzt');
});

test('preserves trimming, input order and Unicode in the original fingerprint', () => {
  const profile: StudentProfile = {
    ...fixtureProfile,
    educationLevel: 'other',
    educationCustom: '  \tAutodidact 🧪\n',
    academicStage: null,
    interests: { selected: ['Data Analysis', 'Systems'], custom: ['Café', '設計'] },
    skills: { isBeginner: false, selected: ['Python', '🧪'], description: 'Portfolio & labs' },
    careerPriorities: { selected: ['Independence', 'Impact'], custom: ['Créativité'] },
  };

  // Captured before the fix using the original onboarding and API skills field order.
  expect(computeProfileFingerprint(profile)).toBe('1kdt5xq');
  expect(computeProfileFingerprint(profileFromJsonb(profile))).toBe('1kdt5xq');
  expect(computeProfileFingerprint({ ...profile, educationCustom: 'Autodidact 🧪' })).toBe('1kdt5xq');
  expect(computeProfileFingerprint({
    ...profile,
    interests: { ...profile.interests, selected: ['Systems', 'Data Analysis'] },
  })).toBe('1qojkb2');
});
