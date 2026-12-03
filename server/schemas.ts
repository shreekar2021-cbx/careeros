import { isIP } from 'node:net';
import { z } from 'zod';
import { CAREER_TITLE_MAX_LENGTH, CAREER_TITLE_MIN_LENGTH } from '../src/types/careerIntelligence.js';

export const StudentProfileInputSchema = z.object({
  id: z.string().trim().min(1).max(80),
  mode: z.enum(['personal', 'demo']),
  schemaVersion: z.literal(1),
  educationLevel: z
    .enum([
      'school',
      'intermediate',
      'diploma',
      'undergraduate',
      'postgraduate',
      'graduated',
      'other',
    ])
    .nullable(),
  educationCustom: z.string().max(120),
  academicDiscipline: z.object({
    category: z
      .enum([
        'engineering',
        'medicine',
        'commerce',
        'law',
        'business',
        'science',
        'humanities',
        'design',
        'other',
      ])
      .nullable(),
    label: z.string().max(120),
    customInput: z.string().max(120),
  }),
  academicStage: z.string().max(120).nullable(),
  interests: z.object({
    selected: z.array(z.string().max(80)).max(25),
    custom: z.array(z.string().max(80)).max(25),
  }),
  skills: z.object({
    isBeginner: z.boolean(),
    selected: z.array(z.string().max(80)).max(30),
    description: z.string().max(320),
  }),
  careerAspirations: z.object({
    clarity: z
      .enum([
        'specific_goal',
        'few_ideas',
        'explore_options',
        'completely_undecided',
      ])
      .nullable(),
    targetRole: z.string().max(140),
    candidateIdeas: z.string().max(180),
    explorationFocus: z.string().max(180),
  }),
  learningTime: z
    .enum([
      '15_30_min_day',
      '1_hour_day',
      '2_3_hours_day',
      'weekends_only',
      'full_time',
    ])
    .nullable(),
  careerPriorities: z.object({
    selected: z.array(z.string().max(80)).max(20),
    custom: z.array(z.string().max(80)).max(20),
  }),
  completed: z.boolean(),
  updatedAt: z.string().max(64),
});

const careerTitleSchema = z.string().trim().min(CAREER_TITLE_MIN_LENGTH).max(CAREER_TITLE_MAX_LENGTH);

export const CareerRecommendationSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: careerTitleSchema,
  disciplineFit: z.string().trim().min(2).max(240),
  whyItSuitsYou: z.string().trim().min(10).max(1000),
  requiredSkills: z.array(z.string().trim().min(1).max(140)).min(3).max(10),
  qualifications: z.string().trim().min(4).max(600),
  outlookSummary: z.string().trim().min(10).max(800),
});

const CareerRecommendationListSchema = z.array(CareerRecommendationSchema).length(3)
  .refine((recommendations) => new Set(recommendations.map(({ id }) => id)).size === recommendations.length);

export const IntelligenceRequestSchema = z.object({
  profile: StudentProfileInputSchema,
  preferredCareerId: z.string().trim().min(1).max(80).optional(),
  preferredCareerTitle: z.string().trim().min(2).max(120).optional(),
  existingRecommendations: CareerRecommendationListSchema.optional(),
});

const BLOCKED_URL_HOSTS = new Set([
  'example.com',
  'www.example.com',
  'localhost',
  '127.0.0.1',
  'placeholder.com',
]);

const KNOWN_PAID_OR_PAYWALLED_HOSTS = new Set([
  'udemy.com',
  'www.udemy.com',
  'coursera.org',
  'www.coursera.org',
  'edx.org',
  'www.edx.org',
  'pluralsight.com',
  'www.pluralsight.com',
  'educative.io',
  'www.educative.io',
  'codecademy.com',
  'www.codecademy.com',
  'datacamp.com',
  'www.datacamp.com',
  'brilliant.org',
  'www.brilliant.org',
  'skillshare.com',
  'www.skillshare.com',
  'masterclass.com',
  'www.masterclass.com',
  'linkedin.com',
  'www.linkedin.com',
]);

const VERIFIED_FREE_HOSTS = new Set([
  'ocw.mit.edu',
  'missing.csail.mit.edu',
  'pdos.csail.mit.edu',
  'cs50.harvard.edu',
  'pll.harvard.edu',
  'oyc.yale.edu',
  'see.stanford.edu',
  'web.stanford.edu',
  'freecodecamp.org',
  'www.freecodecamp.org',
  'khanacademy.org',
  'www.khanacademy.org',
  'developer.mozilla.org',
  'web.dev',
  'typescriptlang.org',
  'www.typescriptlang.org',
  'kaggle.com',
  'www.kaggle.com',
  'huggingface.co',
  'openstax.org',
  'nptel.ac.in',
  'archive.nptel.ac.in',
  'swayam.gov.in',
  'fullstackopen.com',
  'pubmed.ncbi.nlm.nih.gov',
  'archive.cdc.gov',
  'www.cdc.gov',
  'postgresql.org',
  'www.postgresql.org',
  'docs.python.org',
  'react.dev',
  'pytorch.org',
  'docs.pytorch.org',
  'tensorflow.org',
  'www.tensorflow.org',
  'scikit-learn.org',
  'learn.microsoft.com',
  'theodinproject.com',
  'www.theodinproject.com',
  'roadmap.sh',
  'pages.stern.nyu.edu',
  'corporatefinanceinstitute.com',
  'law.cornell.edu',
  'www.law.cornell.edu',
]);

function getPublicHttpsHost(value: string): string | null {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname;
    if (
      parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port ||
      !host.includes('.') || isIP(host) ||
      /\.(?:localhost|local|internal|lan|home\.arpa|invalid|test|example|onion|alt)$/.test(host) ||
      host.endsWith('.') || BLOCKED_URL_HOSTS.has(host)
    ) return null;
    return host;
  } catch {
    return null;
  }
}

function getFreeResourceHost(value: string): string | null {
  const host = getPublicHttpsHost(value);
  if (!host) return null;
  for (const paidHost of KNOWN_PAID_OR_PAYWALLED_HOSTS) {
    if (host === paidHost || host.endsWith(`.${paidHost}`)) return null;
  }
  return host;
}

export function isAllowedFreeResourceUrl(value: string, groundedUrls?: Set<string>): boolean {
  const host = getFreeResourceHost(value);
  return host !== null && (VERIFIED_FREE_HOSTS.has(host) || groundedUrls?.has(value) === true);
}

export const LearningResourceSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(3).max(160),
  platform: z.string().trim().min(2).max(80),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine(
      (value) => getFreeResourceHost(value) !== null,
      'Resource URL must be an external non-paywalled HTTPS URL.',
    ),
  isPrimaryFirstStep: z.boolean(),
  skillsCovered: z.array(z.string().trim().min(1).max(120)).min(2).max(10),
  estimatedDuration: z.string().trim().min(2).max(120),
  reasonRecommended: z.string().trim().min(10).max(750),
  costLabel: z.literal('Free'),
});

const RoadmapMilestoneSchema = z.object({
  id: z.string().trim().min(1).max(80),
  order: z.number().int().min(1).max(10),
  title: z.string().trim().min(3).max(180),
  phaseLabel: z.string().trim().min(2).max(100),
  summary: z.string().trim().min(10).max(700),
  skillsToAcquire: z.array(z.string().trim().min(1).max(120)).min(2).max(10),
  practicalActivities: z.array(z.string().trim().min(4).max(400)).min(2).max(6),
  estimatedDuration: z.string().trim().min(2).max(120),
});

export const GeminiCareerOutputSchema = z.object({
  selectedCareerId: z.string().trim().min(1).max(80),
  recommendedCareerPathSummary: z.string().trim().min(15).max(1200),
  immediateNextStep: z.string().trim().min(10).max(800),
  recommendations: CareerRecommendationListSchema,
  roadmap: z.array(RoadmapMilestoneSchema).min(4).max(7),
  firstLearningResource: LearningResourceSchema,
  supportingResources: z.array(LearningResourceSchema).min(1).max(5),
});

export const PersistedCareerPlanSchema = GeminiCareerOutputSchema.extend({
  supportingResources: z.array(LearningResourceSchema).max(5),
  schemaVersion: z.literal(1),
  source: z.enum(['gemini', 'groq', 'sample-fallback']),
  modelUsed: z.string().max(120).optional(),
  generatedAt: z.string().max(64),
  profileFingerprint: z.string().trim().min(1).max(80),
});

export const CareerProgressEntrySchema = z.object({
  completedMilestoneIds: z.array(z.string().trim().min(1).max(80)).max(20),
  resourceStatuses: z.record(
    z.string().trim().min(1).max(80),
    z.enum(['not_started', 'in_progress', 'completed']),
  ),
});

const ReadinessQuestionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  prompt: z.string().trim().min(8).max(900),
  topic: z.string().trim().min(2).max(140),
  options: z.array(z.string().trim().min(2).max(500)).length(4),
});

export const ReadinessQuizModelOutputSchema = z.object({
  instructions: z.string().trim().min(8).max(900),
  questions: z.array(ReadinessQuestionSchema).min(4).max(6)
    .refine((questions) => new Set(questions.map(({ id }) => id)).size === questions.length),
});

export const ReadinessEvaluationModelOutputSchema = z.object({
  readinessBand: z.enum([
    'Early Foundation',
    'Building Momentum',
    'Internship Ready',
    'Entry-Role Competitive',
  ]),
  summary: z.string().trim().min(15).max(1200),
  verifiedStrengths: z.array(z.string().trim().min(3).max(500)).min(2).max(6),
  skillGaps: z.array(z.string().trim().min(3).max(500)).min(2).max(6),
  preparationActions: z.array(z.string().trim().min(4).max(600)).min(3).max(6),
  questionFeedback: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(80),
        assessment: z.string().trim().min(8).max(800),
        isStrong: z.boolean(),
      }),
    )
    .min(4)
    .max(6),
});

export const DiscoveryPlatformSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(100),
  url: z.string().trim().max(300).refine((value) => getPublicHttpsHost(value) !== null),
  focus: z.string().trim().min(4).max(180),
  howToUse: z.string().trim().min(8).max(300),
});

const PersistedReadinessResultSchema = z.object({
  schemaVersion: z.literal(1),
  careerId: z.string().trim().min(1).max(80),
  careerTitle: careerTitleSchema,
  source: z.enum(['groq', 'gemini', 'sample-fallback']),
  modelUsed: z.string().max(120).optional(),
  evaluatedAt: z.string().max(64),
  readinessBand: z.enum([
    'Early Foundation',
    'Building Momentum',
    'Internship Ready',
    'Entry-Role Competitive',
  ]),
  summary: z.string().trim().min(10).max(1200),
  verifiedStrengths: z.array(z.string().trim().min(2).max(500)).max(8),
  skillGaps: z.array(z.string().trim().min(2).max(500)).max(8),
  preparationActions: z.array(z.string().trim().min(2).max(600)).max(8),
  questionFeedback: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(80),
        prompt: z.string().trim().min(4).max(900),
        topic: z.string().trim().min(2).max(140),
        selectedOption: z.string().trim().min(1).max(500),
        assessment: z.string().trim().min(4).max(800),
        isStrong: z.boolean(),
      }),
    )
    .max(8),
  discoveryPlatforms: z.array(DiscoveryPlatformSchema).max(6),
});

const ReadinessGenerateRequestSchema = z.object({
  action: z.literal('generate'),
  profile: StudentProfileInputSchema,
  career: CareerRecommendationSchema,
  completedMilestoneTitles: z.array(z.string().max(160)).max(10).default([]),
});

const ReadinessEvaluateRequestSchema = z.object({
  action: z.literal('evaluate'),
  profile: StudentProfileInputSchema,
  career: CareerRecommendationSchema,
  completedMilestoneTitles: z.array(z.string().max(160)).max(10).default([]),
  questions: z.array(ReadinessQuestionSchema).min(4).max(6),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(80),
        selectedIndex: z.number().int().min(0).max(3),
      }),
    )
    .min(4)
    .max(6),
});

export const ReadinessRequestSchema = z.discriminatedUnion('action', [
  ReadinessGenerateRequestSchema,
  ReadinessEvaluateRequestSchema,
]);

export const AccountStatePutSchema = z.object({
  profile: StudentProfileInputSchema.nullable().optional(),
  activeCareerId: z.string().trim().min(1).max(80).nullable().optional(),
  plans: z.array(PersistedCareerPlanSchema).max(6).optional(),
  progressByCareerId: z
    .record(z.string().trim().min(1).max(140), CareerProgressEntrySchema)
    .optional(),
  readinessByCareerId: z
    .record(z.string().trim().min(1).max(140), PersistedReadinessResultSchema)
    .optional(),
  clearProfile: z.boolean().optional(),
});

export type IntelligenceRequestPayload = z.infer<typeof IntelligenceRequestSchema>;
export type GeminiCareerOutput = z.infer<typeof GeminiCareerOutputSchema>;
export type ReadinessRequestPayload = z.infer<typeof ReadinessRequestSchema>;
export type AccountStatePutPayload = z.infer<typeof AccountStatePutSchema>;
