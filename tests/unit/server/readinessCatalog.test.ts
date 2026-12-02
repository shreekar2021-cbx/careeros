import { describe, expect, it } from 'vitest';
import { getDiscoveryPlatformsForDiscipline } from '../../../server/readinessService.js';
import type { DisciplineCategory } from '../../../src/types/studentProfile.js';

const cases = [
  ['engineering', 'platform-wellfound'],
  ['medicine', 'platform-nih-training'],
  ['commerce', 'platform-internshala'],
  ['business', 'platform-internshala'],
  ['law', 'platform-idealist'],
  ['humanities', 'platform-idealist'],
  ['science', 'platform-aicte'],
  ['design', 'platform-wellfound'],
  [null, 'platform-linkedin'],
] as const satisfies ReadonlyArray<readonly [DisciplineCategory | null, string]>;

describe('readiness discovery catalog', () => {
  it.each(cases)('provides public discovery directories relevant to %s', (discipline, expected) => {
    const platforms = getDiscoveryPlatformsForDiscipline(discipline);
    expect(platforms.map(({ id }) => id)).toContain(expected);
    expect(new Set(platforms.map(({ id }) => id)).size).toBe(4);
    expect(platforms.every(({ url }) => new URL(url).protocol === 'https:')).toBe(true);
  });
});
