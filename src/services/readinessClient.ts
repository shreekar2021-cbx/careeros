import * as z from 'zod/mini';
import {
  evaluateDemoReadiness,
  generateDemoReadinessQuiz,
} from '../data/demoReadinessSamples';
import { syncRegisteredAccountPatch } from './accountSync';
import { getActiveRegisteredUser, getPersonalStorageScope } from '../storage/accountScope';
import { saveReadinessResult } from '../storage/readinessStorage';
import {
  CAREER_TITLE_MAX_LENGTH,
  CAREER_TITLE_MIN_LENGTH,
  type CareerRecommendation,
} from '../types/careerIntelligence';
import type {
  ReadinessAnswerSubmission,
  ReadinessAssessmentQuiz,
  ReadinessEvaluationResult,
} from '../types/readiness';
import type { ProfileMode, StudentProfile } from '../types/studentProfile';

interface ReadinessOptions {
  mode: ProfileMode;
  profile: StudentProfile;
  career: CareerRecommendation;
  completedMilestoneTitles: string[];
  signal?: AbortSignal;
}

type ReadinessRequest =
  | { action: 'generate' }
  | {
      action: 'evaluate';
      questions: ReadinessAssessmentQuiz['questions'];
      answers: ReadinessAnswerSubmission[];
    };

const text = z.string().check(z.minLength(1));
const errorResponseSchema = z.object({ error: text });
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

async function postReadiness(
  options: ReadinessOptions,
  request: ReadinessRequest,
  failureMessage: string,
): Promise<unknown> {
  const { action, ...details } = request;
  const response = await fetch('/api/career/readiness', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    body: JSON.stringify({
      action,
      profile: options.profile,
      career: options.career,
      completedMilestoneTitles: options.completedMilestoneTitles,
      ...details,
    }),
  });

  const data: unknown = await response.json();
  if (!response.ok) {
    const errorResponse = errorResponseSchema.safeParse(data);
    throw new Error(errorResponse.success ? errorResponse.data.error : `${failureMessage} (${response.status}).`);
  }
  return data;
}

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

export async function generateCareerReadinessQuiz(options: ReadinessOptions): Promise<ReadinessAssessmentQuiz> {
  if (options.mode === 'demo') {
    return generateDemoReadinessQuiz(options.profile, options.career);
  }

  const data = await postReadiness(
    options, { action: 'generate' }, 'Unable to generate career readiness assessment',
  );
  return parseReadinessResponse(
    quizResponseSchema, data, options.career.id, 'The readiness service returned an invalid quiz.',
  );
}

export async function evaluateCareerReadinessAnswers(options: ReadinessOptions & {
  quiz: ReadinessAssessmentQuiz;
  answers: ReadinessAnswerSubmission[];
}): Promise<ReadinessEvaluationResult> {
  const initialScope = getPersonalStorageScope();
  const demoResult = options.mode === 'demo'
    ? evaluateDemoReadiness(options.profile, options.career, options.answers)
    : null;
  const data = demoResult ? null : await postReadiness(options, {
    action: 'evaluate',
    questions: options.quiz.questions,
    answers: options.answers,
  }, 'Unable to evaluate readiness answers');

  options.signal?.throwIfAborted();
  if (options.mode === 'personal' && initialScope !== getPersonalStorageScope()) {
    throw new DOMException('Career session changed.', 'AbortError');
  }

  const result = demoResult ?? parseReadinessResponse(
    evaluationResponseSchema, data, options.career.id, 'The readiness service returned an invalid evaluation.',
  );
  saveReadinessResult(options.mode, options.profile.id, result);

  if (options.mode === 'personal' && getActiveRegisteredUser()) {
    void syncRegisteredAccountPatch({
      readinessByCareerId: { [result.careerId]: result },
    });
  }

  return result;
}
