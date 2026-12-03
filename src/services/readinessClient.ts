import {
  evaluateDemoReadiness,
  generateDemoReadinessQuiz,
} from '../data/demoReadinessSamples';
import { syncRegisteredAccountPatch } from './accountSync';
import { getActiveRegisteredUser, getPersonalStorageScope } from '../storage/accountScope';
import { saveReadinessResult } from '../storage/readinessStorage';
import type { CareerRecommendation } from '../types/careerIntelligence';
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

function loadReadinessValidation(signal?: AbortSignal) {
  signal?.throwIfAborted();
  const validation = import('./readinessResponseValidation');
  if (!signal) return validation;

  return new Promise<typeof import('./readinessResponseValidation')>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    void validation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function postReadiness(
  options: ReadinessOptions,
  request: ReadinessRequest,
  failureMessage: string,
) {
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
    if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' && data.error.length) {
      throw new Error(data.error);
    }
    throw new Error(`${failureMessage} (${response.status}).`);
  }

  return { data, validation: await loadReadinessValidation(options.signal) };
}

export async function generateCareerReadinessQuiz(options: ReadinessOptions): Promise<ReadinessAssessmentQuiz> {
  if (options.mode === 'demo') {
    return generateDemoReadinessQuiz(options.profile, options.career);
  }

  const { data, validation } = await postReadiness(
    options, { action: 'generate' }, 'Unable to generate career readiness assessment',
  );
  options.signal?.throwIfAborted();
  return validation.parseReadinessQuiz(data, options.career.id);
}

export async function evaluateCareerReadinessAnswers(options: ReadinessOptions & {
  quiz: ReadinessAssessmentQuiz;
  answers: ReadinessAnswerSubmission[];
}): Promise<ReadinessEvaluationResult> {
  const initialScope = getPersonalStorageScope();
  const response = options.mode === 'demo' ? null : await postReadiness(options, {
    action: 'evaluate',
    questions: options.quiz.questions,
    answers: options.answers,
  }, 'Unable to evaluate readiness answers');

  options.signal?.throwIfAborted();
  if (options.mode === 'personal' && initialScope !== getPersonalStorageScope()) {
    throw new DOMException('Career session changed.', 'AbortError');
  }

  const result = response
    ? response.validation.parseReadinessEvaluation(response.data, options.career.id)
    : evaluateDemoReadiness(options.profile, options.career, options.answers);
  saveReadinessResult(options.mode, options.profile.id, result);

  if (options.mode === 'personal' && getActiveRegisteredUser()) {
    void syncRegisteredAccountPatch({
      readinessByCareerId: { [result.careerId]: result },
    });
  }

  return result;
}
