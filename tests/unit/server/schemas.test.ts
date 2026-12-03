import { describe, expect, it } from 'vitest';
import {
  AccountStatePutSchema,
  CareerProgressEntrySchema,
  DiscoveryPlatformSchema,
  GeminiCareerOutputSchema,
  IntelligenceRequestSchema,
  LearningResourceSchema,
  PersistedCareerPlanSchema,
  ReadinessEvaluationModelOutputSchema,
  ReadinessQuizModelOutputSchema,
  ReadinessRequestSchema,
  StudentProfileInputSchema,
  isAllowedFreeResourceUrl,
} from '../../../server/schemas.js';
import { getFreeResourceHost, getPublicHttpsHost } from '../../../server/urlPolicy.js';
import {
  careerModelOutput,
  evaluateReadinessPayload,
  evaluationModelOutput,
  fixtureProfile,
  generateReadinessPayload,
  persistedPlan,
  quizModelOutput,
} from '../../fixtures/serverFixtures.js';

describe('student and career payloads', () => {
  it('round-trips a complete student profile and its intended career focus', () => {
    expect(StudentProfileInputSchema.parse(fixtureProfile)).toEqual(fixtureProfile);
    const input = { profile: fixtureProfile, preferredCareerId: 'data-analyst' };
    expect(IntelligenceRequestSchema.parse(input)).toEqual(input);
  });

  it.each([
    { id: ' ' },
    { mode: 'registered' },
    { schemaVersion: 2 },
    { educationLevel: 'university' },
    { learningTime: 'unlimited' },
    { academicDiscipline: { category: 'unsupported', label: 'Unknown', customInput: '' } },
    { interests: { selected: Array.from({ length: 26 }, () => 'Python'), custom: [] } },
  ])('rejects structurally invalid profile fields (%j)', (overrides) => {
    expect(StudentProfileInputSchema.safeParse({ ...fixtureProfile, ...overrides }).success)
      .toBe(false);
  });

  it('rejects plans with too few recommendations or milestones', () => {
    expect(GeminiCareerOutputSchema.parse(careerModelOutput).roadmap).toHaveLength(5);
    expect(GeminiCareerOutputSchema.safeParse({
      ...careerModelOutput, recommendations: careerModelOutput.recommendations.slice(0, 2),
    }).success).toBe(false);
    expect(GeminiCareerOutputSchema.safeParse({
      ...careerModelOutput, roadmap: careerModelOutput.roadmap.slice(0, 3),
    }).success).toBe(false);
  });

  it('rejects multiple recommendation cards that identify the same career', () => {
    const [first, second] = careerModelOutput.recommendations;
    expect(GeminiCareerOutputSchema.safeParse({
      ...careerModelOutput, recommendations: [first, second, first],
    }).success).toBe(false);
  });

  it('distinguishes a persisted plan and its progress from raw model output', () => {
    expect(PersistedCareerPlanSchema.safeParse(careerModelOutput).success).toBe(false);
    expect(PersistedCareerPlanSchema.parse(persistedPlan)).toEqual(persistedPlan);
    expect(CareerProgressEntrySchema.safeParse({
      completedMilestoneIds: ['milestone-1'], resourceStatuses: { 'python-course': 'started' },
    }).success).toBe(false);
  });

  it('keeps client-supplied identity out of the account patch', () => {
    const result = AccountStatePutSchema.safeParse({
      userId: 'another-user',
      profile: fixtureProfile,
    });
    if (result.success) expect(result.data).not.toHaveProperty('userId');
    expect(AccountStatePutSchema.parse({ profile: fixtureProfile })).toEqual({
      profile: fixtureProfile,
    });
  });
});

describe('learning URL policy', () => {
  it('accepts curated sites and an exact explicitly grounded public URL', () => {
    const url = 'https://courses.university.edu/course-one';
    expect(isAllowedFreeResourceUrl(careerModelOutput.firstLearningResource.url)).toBe(true);
    expect(isAllowedFreeResourceUrl(url)).toBe(false);
    expect(isAllowedFreeResourceUrl(url, new Set([url]))).toBe(true);
    expect(isAllowedFreeResourceUrl(`${url}/unverified`, new Set([url]))).toBe(false);
  });

  it.each([
    'not a url',
    'http://cs50.harvard.edu/python/',
    'https://localhost/course',
    'https://www.udemy.com/course/example/',
    'https://catalog.udemy.com/course/example/',
    'https://example.com/course',
    'https://docs.python.org:8443/course',
    'https://portal.internal/course',
    'https://docs.python.org./course',
    'https://student@docs.python.org/course',
    'file:///tmp/course',
  ])('rejects a URL outside the HTTPS/free-site policy: %s', (url) => {
    expect(isAllowedFreeResourceUrl(url, new Set([url]))).toBe(false);
    expect(LearningResourceSchema.safeParse({
      ...careerModelOutput.firstLearningResource, url,
    }).success).toBe(false);
  });

  it('requires the explicit Free price label in model and stored resources', () => {
    expect(LearningResourceSchema.safeParse({
      ...careerModelOutput.firstLearningResource, costLabel: 'Free trial',
    }).success).toBe(false);
  });

  it('allows a stored plan with only one verified resource and rejects non-HTTPS discovery links', () => {
    expect(PersistedCareerPlanSchema.safeParse({ ...persistedPlan, supportingResources: [] }).success)
      .toBe(true);
    const discovery = {
      id: 'platform-indeed',
      name: 'Indeed',
      url: 'https://www.indeed.com/',
      focus: 'Entry-level roles',
      howToUse: 'Filter job descriptions for entry-level work.',
    };
    expect(DiscoveryPlatformSchema.safeParse(discovery).success).toBe(true);
    expect(DiscoveryPlatformSchema.safeParse({ ...discovery, url: 'file:///tmp/jobs' }).success)
      .toBe(false);
  });

  it('validates public HTTPS and non-paywalled resource hosts directly via urlPolicy', () => {
    expect(getPublicHttpsHost('https://docs.python.org/3/')).toBe('docs.python.org');
    expect(getPublicHttpsHost('https://127.0.0.1/path')).toBeNull();
    expect(getPublicHttpsHost('https://[2001:db8::1]/path')).toBeNull();
    expect(getFreeResourceHost('https://sub.coursera.org/learn')).toBeNull();
    expect(getFreeResourceHost('https://openstax.org/subjects')).toBe('openstax.org');
  });
});

describe('readiness payloads', () => {
  it('discriminates generation and evaluation and defaults milestone titles', () => {
    const { completedMilestoneTitles: _, ...requestWithoutMilestones } = generateReadinessPayload;
    expect(ReadinessRequestSchema.parse(requestWithoutMilestones).completedMilestoneTitles)
      .toEqual([]);
    expect(ReadinessRequestSchema.parse(evaluateReadinessPayload).action).toBe('evaluate');
    expect(ReadinessRequestSchema.safeParse({ action: 'score' }).success).toBe(false);
  });

  it('rejects invalid quiz choices and unsupported claims of readiness', () => {
    const wrongAnswer = { ...evaluateReadinessPayload.answers[0], selectedIndex: 4 };
    expect(ReadinessRequestSchema.safeParse({
      ...evaluateReadinessPayload,
      answers: [wrongAnswer, ...evaluateReadinessPayload.answers.slice(1)],
    }).success).toBe(false);
    expect(ReadinessEvaluationModelOutputSchema.safeParse(evaluationModelOutput).success).toBe(true);
    expect(ReadinessEvaluationModelOutputSchema.safeParse({
      ...evaluationModelOutput, readinessBand: 'Guaranteed employment',
    }).success).toBe(false);
  });

  it('requires each generated readiness scenario to have its own ID', () => {
    const [first, ...remaining] = quizModelOutput.questions;
    expect(ReadinessQuizModelOutputSchema.safeParse(quizModelOutput).success).toBe(true);
    expect(ReadinessQuizModelOutputSchema.safeParse({
      ...quizModelOutput, questions: [first, first, ...remaining.slice(1)],
    }).success).toBe(false);
  });
});
