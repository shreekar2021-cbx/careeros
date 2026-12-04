import { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateCareerReadinessAnswers,
  generateCareerReadinessQuiz,
} from '../services/readinessClient';
import { getActiveRegisteredUser } from '../storage/accountScope';
import type { ActiveDashboardSession } from '../storage/profileStorage';
import { loadReadinessResult, subscribeReadinessStorage } from '../storage/readinessStorage';
import type { CareerRecommendation } from '../types/careerIntelligence';
import type {
  ReadinessAnswerSubmission,
  ReadinessAssessmentQuiz,
  ReadinessEvaluationResult,
} from '../types/readiness';

type AssessmentStage = 'generating' | 'evaluating';

export function useReadinessAssessment(
  session: ActiveDashboardSession,
  career: CareerRecommendation | null,
  completedMilestoneTitles: string[],
) {
  const { mode, accountUserId, profile } = session;
  const profileId = profile?.id;
  const careerId = career?.id;
  const assessmentKey = JSON.stringify([mode, accountUserId, profileId, careerId]);

  const readSavedResult = useCallback(() => {
    if (!profileId || !careerId) return null;
    if (mode === 'personal' && accountUserId !== (getActiveRegisteredUser()?.id ?? null)) {
      return null;
    }
    return loadReadinessResult(mode, profileId, careerId);
  }, [accountUserId, careerId, mode, profileId]);

  const [stateKey, setStateKey] = useState(assessmentKey);
  const [savedResult, setSavedResult] = useState<ReadinessEvaluationResult | null>(readSavedResult);
  const [quiz, setQuiz] = useState<ReadinessAssessmentQuiz | null>(null);
  const [answers, setAnswers] = useState<Partial<Record<string, number>>>({});
  const [stage, setStage] = useState<AssessmentStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pendingRequest = useRef<{ key: string; controller: AbortController } | null>(null);

  if (stateKey !== assessmentKey) {
    setStateKey(assessmentKey);
    setSavedResult(readSavedResult());
    setQuiz(null);
    setAnswers({});
    setError(null);
    setStage(null);
  }

  useEffect(() => {
    const unsubscribe = subscribeReadinessStorage(() => setSavedResult(readSavedResult()));
    return () => {
      if (pendingRequest.current?.key === assessmentKey) {
        pendingRequest.current.controller.abort();
      }
      unsubscribe();
    };
  }, [assessmentKey, readSavedResult]);

  async function runAssessment<T>(
    nextStage: AssessmentStage,
    request: (signal: AbortSignal) => Promise<T>,
    applyResult: (result: T) => void,
    failureMessage: string,
  ): Promise<void> {
    pendingRequest.current?.controller.abort();
    const controller = new AbortController();
    const { signal } = controller;
    pendingRequest.current = { key: assessmentKey, controller };
    setError(null);
    setStage(nextStage);
    try {
      const result = await request(signal);
      if (!signal.aborted) applyResult(result);
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : failureMessage);
    } finally {
      if (!signal.aborted) setStage(null);
    }
  }

  function startAssessment() {
    if (!profile || !career) return;
    setAnswers({});
    void runAssessment(
      'generating',
      (signal) =>
        generateCareerReadinessQuiz({ mode, profile, career, completedMilestoneTitles, signal }),
      setQuiz,
      'Could not generate readiness questions right now.',
    );
  }

  function submitAnswers() {
    if (!profile || !career || !quiz) return;
    const submission: ReadinessAnswerSubmission[] = [];
    for (const { id } of quiz.questions) {
      const selectedIndex = answers[id];
      if (selectedIndex === undefined) {
        setError('Select an answer for each diagnostic question before evaluating.');
        return;
      }
      submission.push({ questionId: id, selectedIndex });
    }

    void runAssessment(
      'evaluating',
      (signal) =>
        evaluateCareerReadinessAnswers({
          mode,
          profile,
          career,
          completedMilestoneTitles,
          quiz,
          answers: submission,
          signal,
        }),
      (result) => {
        setSavedResult(result);
        setQuiz(null);
      },
      'Could not evaluate your responses right now.',
    );
  }

  function selectAnswer(questionId: string, optionIndex: number) {
    setAnswers((previous) => ({ ...previous, [questionId]: optionIndex }));
  }

  function cancelQuiz() {
    setQuiz(null);
    setError(null);
  }

  return {
    quiz,
    answers,
    savedResult,
    error,
    stageLoading: stage === 'generating',
    evaluating: stage === 'evaluating',
    startAssessment,
    submitAnswers,
    selectAnswer,
    cancelQuiz,
  };
}
