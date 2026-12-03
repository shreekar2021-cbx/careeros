import { expect, test } from 'vitest';
import { DEMO_PROFILES } from '../../src/data/demoProfiles';
import type { StudentProfile } from '../../src/types/studentProfile';
import { computeProfileFingerprint } from '../../src/utils/profileFingerprint';
import { fixtureProfile } from '../fixtures/serverFixtures';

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

test('preserves trimming, input order and Unicode in the original fingerprint', () => {
  const profile: StudentProfile = {
    ...fixtureProfile,
    educationLevel: 'other',
    educationCustom: '  \tAutodidact 🧪\n',
    academicStage: null,
    interests: { selected: ['Data Analysis', 'Systems'], custom: ['Café', '設計'] },
    skills: { description: 'Portfolio & labs', selected: ['Python', '🧪'], isBeginner: false },
    careerPriorities: { selected: ['Independence', 'Impact'], custom: ['Créativité'] },
  };

  expect(computeProfileFingerprint(profile)).toBe('d1q4g6');
  expect(computeProfileFingerprint({ ...profile, educationCustom: 'Autodidact 🧪' })).toBe('d1q4g6');
  expect(computeProfileFingerprint({
    ...profile,
    interests: { ...profile.interests, selected: ['Systems', 'Data Analysis'] },
  })).toBe('j80g6');
});
