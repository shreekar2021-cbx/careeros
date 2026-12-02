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

export async function generateCareerReadinessQuiz(options: {
  mode: ProfileMode;
  profile: StudentProfile;
  career: CareerRecommendation;
  completedMilestoneTitles: string[];
  signal?: AbortSignal;
}): Promise<ReadinessAssessmentQuiz> {
  if (options.mode === 'demo') {
    return generateDemoReadinessQuiz(options.profile, options.career);
  }

  const response = await fetch('/api/career/readiness', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    body: JSON.stringify({
      action: 'generate',
      profile: options.profile,
      career: options.career,
      completedMilestoneTitles: options.completedMilestoneTitles,
    }),
  });

  const data = (await response.json()) as ReadinessAssessmentQuiz & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(
      data?.error ||
        `Unable to generate career readiness assessment (${response.status}).`,
    );
  }
  return data;
}

export async function evaluateCareerReadinessAnswers(options: {
  mode: ProfileMode;
  profile: StudentProfile;
  career: CareerRecommendation;
  completedMilestoneTitles: string[];
  quiz: ReadinessAssessmentQuiz;
  answers: ReadinessAnswerSubmission[];
  signal?: AbortSignal;
}): Promise<ReadinessEvaluationResult> {
  let result: ReadinessEvaluationResult;
  const initialScope = getPersonalStorageScope();

  if (options.mode === 'demo') {
    result = evaluateDemoReadiness(options.profile, options.career, options.answers);
  } else {
    const response = await fetch('/api/career/readiness', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options.signal,
      body: JSON.stringify({
        action: 'evaluate',
        profile: options.profile,
        career: options.career,
        completedMilestoneTitles: options.completedMilestoneTitles,
        questions: options.quiz.questions,
        answers: options.answers,
      }),
    });

    const data = (await response.json()) as ReadinessEvaluationResult & {
      error?: string;
    };
    if (!response.ok) {
      throw new Error(
        data?.error ||
          `Unable to evaluate readiness answers (${response.status}).`,
      );
    }
    result = data;
  }

  options.signal?.throwIfAborted();
  if (options.mode === 'personal' && initialScope !== getPersonalStorageScope()) {
    throw new DOMException('Career session changed.', 'AbortError');
  }
  saveReadinessResult(options.mode, options.profile.id, result);

  if (options.mode === 'personal' && getActiveRegisteredUser()) {
    void syncRegisteredAccountPatch({
      readinessByCareerId: { [result.careerId]: result },
    });
  }

  return result;
}
