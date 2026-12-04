import { useEffect } from 'react';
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
import { useReadinessAssessment } from '../hooks/useReadinessAssessment';
import type { CareerRecommendation } from '../types/careerIntelligence';

function AssessmentPanel({
  career,
  disciplineLabel,
  completedMilestoneCount,
  assessment,
}: {
  career: CareerRecommendation | null;
  disciplineLabel: string;
  completedMilestoneCount: number;
  assessment: ReturnType<typeof useReadinessAssessment>;
}) {
  if (!career) return null;
  if (assessment.quiz && !assessment.evaluating) {
    return (
      <ReadinessQuizView
        quiz={assessment.quiz}
        answers={assessment.answers}
        evaluating={assessment.evaluating}
        onSelectAnswer={assessment.selectAnswer}
        onCancel={assessment.cancelQuiz}
        onSubmit={assessment.submitAnswers}
      />
    );
  }
  if (assessment.stageLoading || assessment.evaluating) return null;
  if (assessment.savedResult) return <ReadinessReportView result={assessment.savedResult} />;
  return (
    <ReadinessIntroCard
      careerTitle={career.title}
      disciplineLabel={disciplineLabel}
      completedMilestoneCount={completedMilestoneCount}
      onStart={assessment.startAssessment}
    />
  );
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

  useEffect(() => {
    document.title = activeCareer
      ? `Internships & Jobs (${activeCareer.title}) — CareerOS`
      : 'Internships & Jobs — CareerOS';
  }, [activeCareer]);

  const completedMilestoneTitles = plan
    ? plan.roadmap
        .filter((m) => progress.completedMilestoneIds.includes(m.id))
        .map((m) => m.title)
    : [];

  const assessment = useReadinessAssessment(session, activeCareer, completedMilestoneTitles);
  const { quiz, savedResult, error, stageLoading, evaluating, startAssessment } = assessment;

  if (!session.profile) return <NoJobsProfileView />;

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

          {activeCareer && !quiz && savedResult && (
            <div className="dashboard-header__actions">
              <button
                type="button"
                className="cta-button cta-button--primary dashboard-compact-cta"
                onClick={startAssessment}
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

        {plan && plan.recommendations.length > 1 && !quiz && (
          <ReadinessCareerSwitcher
            recommendations={plan.recommendations}
            activeCareerId={activeCareer?.id}
            onSelectCareer={selectCareer}
          />
        )}

        {(loading || stageLoading || evaluating) && (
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

        <AssessmentPanel
          career={activeCareer}
          disciplineLabel={session.profile.academicDiscipline.label}
          completedMilestoneCount={completedMilestoneTitles.length}
          assessment={assessment}
        />
      </section>
    </WorkspaceShell>
  );
}
