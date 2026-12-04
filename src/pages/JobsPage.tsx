import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightIcon } from '../components/BrandMark';
import {
  NoJobsProfileView,
  ReadinessCareerSwitcher,
  ReadinessIntroCard,
  getLoadingStatusMessage,
} from '../components/jobs/JobsSupportViews';
import { ReadinessQuizView } from '../components/jobs/ReadinessQuizView';
import { ReadinessReportView } from '../components/jobs/ReadinessReportView';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import {
  evaluateCareerReadinessAnswers,
  generateCareerReadinessQuiz,
} from '../services/readinessClient';
import { getActiveRegisteredUser } from '../storage/accountScope';
import {
  loadReadinessResult,
  subscribeReadinessStorage,
} from '../storage/readinessStorage';
import type {
  ReadinessAssessmentQuiz,
  ReadinessEvaluationResult,
} from '../types/readiness';

type JobsActivePanel = 'none' | 'idle' | 'quiz' | 'report' | 'prompt';

function deriveJobsViewState(input: {
  hasCareer: boolean;
  hasMultipleRecommendations: boolean;
  hasQuiz: boolean;
  hasSavedResult: boolean;
  loading: boolean;
  stageLoading: boolean;
  evaluating: boolean;
}) {
  let activePanel: JobsActivePanel = 'none';
  if (input.hasCareer) {
    if (input.hasQuiz && !input.evaluating) activePanel = 'quiz';
    else if (input.stageLoading || input.evaluating) activePanel = 'idle';
    else if (input.hasSavedResult) activePanel = 'report';
    else activePanel = 'prompt';
  }
  return {
    isBusy: input.loading || input.stageLoading || input.evaluating,
    activePanel,
    showCareerSwitcher: input.hasMultipleRecommendations && !input.hasQuiz,
    showRetakeButton: input.hasCareer && !input.hasQuiz && input.hasSavedResult,
  };
}

export function JobsPage() {
  const {
    session,
    plan,
    activeCareer,
    loading,
    fallbackNotice,
    progress,
    selectCareer,
    regenerate,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  const profileId = session.profile?.id;
  const careerId = activeCareer?.id;
  const assessmentKey = JSON.stringify([session.mode, session.accountUserId, profileId, careerId]);

  const readSavedResult = useCallback(() => {
    if (!profileId || !careerId) return null;
    if (session.mode === 'personal' && session.accountUserId !== (getActiveRegisteredUser()?.id ?? null)) {
      return null;
    }
    return loadReadinessResult(session.mode, profileId, careerId);
  }, [careerId, profileId, session.accountUserId, session.mode]);

  const [stateKey, setStateKey] = useState(assessmentKey);
  const [savedResult, setSavedResult] = useState<ReadinessEvaluationResult | null>(readSavedResult);
  const [quiz, setQuiz] = useState<ReadinessAssessmentQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [stageLoading, setStageLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assessmentRequest = useRef<{ key: string; controller: AbortController } | null>(null);

  if (stateKey !== assessmentKey) {
    setStateKey(assessmentKey);
    setSavedResult(readSavedResult());
    setQuiz(null);
    setAnswers({});
    setError(null);
    setStageLoading(false);
    setEvaluating(false);
  }

  useEffect(() => {
    document.title = activeCareer
      ? `Internships & Jobs (${activeCareer.title}) — CareerOS`
      : 'Internships & Jobs — CareerOS';
  }, [activeCareer]);

  useEffect(() => {
    const effectKey = assessmentKey;
    const unsubscribe = subscribeReadinessStorage(() => setSavedResult(readSavedResult()));
    return () => {
      if (assessmentRequest.current?.key === effectKey) {
        assessmentRequest.current.controller.abort();
      }
      unsubscribe();
    };
  }, [assessmentKey, readSavedResult]);

  if (!session.profile) {
    return <NoJobsProfileView />;
  }

  const completedMilestoneTitles = plan
    ? plan.roadmap
        .filter((m) => progress.completedMilestoneIds.includes(m.id))
        .map((m) => m.title)
    : [];

  const handleStartAssessment = async () => {
    if (!session.profile || !activeCareer) return;
    assessmentRequest.current?.controller.abort();
    const controller = new AbortController();
    assessmentRequest.current = { key: assessmentKey, controller };
    setError(null);
    setStageLoading(true);
    setAnswers({});
    try {
      const nextQuiz = await generateCareerReadinessQuiz({
        mode: session.mode,
        profile: session.profile,
        career: activeCareer,
        completedMilestoneTitles,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setQuiz(nextQuiz);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate readiness questions right now.',
      );
    } finally {
      if (!controller.signal.aborted) setStageLoading(false);
    }
  };

  const handleSubmitAnswers = async () => {
    if (!session.profile || !activeCareer || !quiz) return;
    if (quiz.questions.some((q) => answers[q.id] === undefined)) {
      setError('Select an answer for each diagnostic question before evaluating.');
      return;
    }

    assessmentRequest.current?.controller.abort();
    const controller = new AbortController();
    assessmentRequest.current = { key: assessmentKey, controller };
    setError(null);
    setEvaluating(true);
    try {
      const submission = quiz.questions.map((q) => ({
        questionId: q.id,
        selectedIndex: answers[q.id],
      }));
      const evaluated = await evaluateCareerReadinessAnswers({
        mode: session.mode,
        profile: session.profile,
        career: activeCareer,
        completedMilestoneTitles,
        quiz,
        answers: submission,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setSavedResult(evaluated);
      setQuiz(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not evaluate your responses right now.',
      );
    } finally {
      if (!controller.signal.aborted) setEvaluating(false);
    }
  };

  const { isBusy, activePanel, showCareerSwitcher, showRetakeButton } = deriveJobsViewState({
    hasCareer: Boolean(activeCareer),
    hasMultipleRecommendations: Boolean(plan && plan.recommendations.length > 1),
    hasQuiz: Boolean(quiz),
    hasSavedResult: Boolean(savedResult),
    loading,
    stageLoading,
    evaluating,
  });

  return (
    <WorkspaceShell
      session={session}
      plan={plan}
      loading={loading}
      fallbackNotice={fallbackNotice}
      onRegenerate={regenerate}
      onSwitchToPersonal={switchToPersonal}
    >
      <section aria-labelledby="jobs-heading">
        <header className="ws-page-header ws-page-header--split">
          <div>
            <p className="ws-eyebrow">Internships & Job Readiness</p>
            <h1
              id="jobs-heading"
              data-route-heading="true"
              tabIndex={-1}
              className="ws-title"
            >
              {activeCareer
                ? `Readiness evaluation for ${activeCareer.title}`
                : 'Domain readiness and opportunity discovery'}
            </h1>
            <p className="ws-subtitle">
              Assess applied domain reasoning across your discipline, surface specific
              skill gaps, prepare structured deliverables, and search verified internship
              and entry-level portals.
            </p>
          </div>

          {showRetakeButton && (
            <div className="dashboard-header__actions">
              <button
                type="button"
                className="cta-button cta-button--primary dashboard-compact-cta"
                onClick={() => void handleStartAssessment()}
                disabled={stageLoading}
              >
                <span>{stageLoading ? 'Preparing questions…' : 'Retake Assessment'}</span>
                <span className="cta-button__arrow">
                  <ArrowRightIcon />
                </span>
              </button>
            </div>
          )}
        </header>

        {showCareerSwitcher && plan && (
          <ReadinessCareerSwitcher
            recommendations={plan.recommendations}
            activeCareerId={activeCareer?.id}
            onSelectCareer={selectCareer}
          />
        )}

        {isBusy && (
          <div className="ws-loading" role="status" aria-live="polite">
            <p className="ws-loading__title">
              {getLoadingStatusMessage(evaluating, stageLoading, activeCareer?.title)}
            </p>
            <div className="ws-loading__bar" />
          </div>
        )}

        {activeCareer && error && (
          <div className="ws-error-box" role="alert">
            <p className="ws-error-box__message">{error}</p>
          </div>
        )}

        {activePanel === 'quiz' && quiz && (
          <ReadinessQuizView
            quiz={quiz}
            answers={answers}
            evaluating={evaluating}
            onSelectAnswer={(questionId, optionIndex) =>
              setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }))
            }
            onCancel={() => {
              setQuiz(null);
              setError(null);
            }}
            onSubmit={() => void handleSubmitAnswers()}
          />
        )}

        {activePanel === 'report' && savedResult && (
          <ReadinessReportView result={savedResult} />
        )}

        {activePanel === 'prompt' && activeCareer && (
          <ReadinessIntroCard
            careerTitle={activeCareer.title}
            disciplineLabel={session.profile.academicDiscipline.label}
            completedMilestoneCount={completedMilestoneTitles.length}
            onStart={() => void handleStartAssessment()}
          />
        )}
      </section>
    </WorkspaceShell>
  );
}
