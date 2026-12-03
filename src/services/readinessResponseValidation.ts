import * as z from 'zod/mini';
import { CAREER_TITLE_MAX_LENGTH, CAREER_TITLE_MIN_LENGTH } from '../types/careerIntelligence';
import type { ReadinessAssessmentQuiz, ReadinessEvaluationResult } from '../types/readiness';

const text = z.string().check(z.minLength(1));
const responseMetadata = {
  schemaVersion: z.literal(1),
  careerId: text,
  careerTitle: z.string().check(z.refine((title) => {
    const length = title.trim().length;
    return length >= CAREER_TITLE_MIN_LENGTH && length <= CAREER_TITLE_MAX_LENGTH;
  })),
  source: z.enum(['groq', 'gemini', 'sample-fallback']),
  modelUsed: z.optional(z.string()),
};

const quizResponseSchema = z.looseObject({
  ...responseMetadata,
  disciplineLabel: text,
  generatedAt: text,
  instructions: text,
  questions: z.array(z.looseObject({
    id: text,
    prompt: text,
    topic: text,
    options: z.array(text).check(z.length(4)),
  })).check(
    z.minLength(4),
    z.maxLength(6),
    z.refine((questions) => new Set(questions.map(({ id }) => id)).size === questions.length),
  ),
});

const evaluationResponseSchema = z.looseObject({
  ...responseMetadata,
  evaluatedAt: text,
  readinessBand: z.enum(['Early Foundation', 'Building Momentum', 'Internship Ready', 'Entry-Role Competitive']),
  summary: text,
  verifiedStrengths: z.array(text),
  skillGaps: z.array(text),
  preparationActions: z.array(text),
  questionFeedback: z.array(z.looseObject({
    questionId: text,
    prompt: text,
    topic: text,
    selectedOption: text,
    assessment: text,
    isStrong: z.boolean(),
  })).check(z.minLength(4), z.maxLength(6)),
  discoveryPlatforms: z.array(z.looseObject({
    id: text,
    name: text,
    url: z.url({ protocol: /^https$/ }),
    focus: text,
    howToUse: text,
  })),
});

function parseReadinessResponse<T extends { careerId: string }>(
  schema: z.ZodMiniType<T>,
  data: unknown,
  careerId: string,
  invalidMessage: string,
): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success || parsed.data.careerId !== careerId.trim()) {
    throw new Error(invalidMessage);
  }
  return parsed.data;
}

export function parseReadinessQuiz(data: unknown, careerId: string): ReadinessAssessmentQuiz {
  return parseReadinessResponse(quizResponseSchema, data, careerId, 'The readiness service returned an invalid quiz.');
}

export function parseReadinessEvaluation(data: unknown, careerId: string): ReadinessEvaluationResult {
  return parseReadinessResponse(evaluationResponseSchema, data, careerId, 'The readiness service returned an invalid evaluation.');
}
