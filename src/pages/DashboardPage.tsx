import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/BrandMark';
import { CareerSelectorSection } from '../components/dashboard/CareerSelectorSection';
import { LearningResourceContent } from '../components/workspace/LearningResourceContent';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import { summarizeRoadmapProgress } from '../utils/roadmapProgress';

const ROADMAP_PREVIEW_COUNT = 3;

export function DashboardPage() {
  const {
    session,
    plan,
    activeCareer,
    loading,
    error,
    fallbackNotice,
    progress,
    selectCareer,
    regenerate,
    updateResourceStatus,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  useEffect(() => {
    document.title =
      session.mode === 'demo' && session.demoPersonaTitle
        ? `Overview (${session.demoPersonaTitle} Demo) — CareerOS`
        : 'Overview — CareerOS';
  }, [session.mode, session.demoPersonaTitle]);

  if (!session.profile) {
    return (
      <section className="foundation-route" aria-labelledby="dashboard-heading">
        <p className="foundation-route__eyebrow">CareerOS Workspace</p>
        <h1
          id="dashboard-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="foundation-route__title"
        >
          No active profile loaded.
        </h1>
        <p className="foundation-route__description">
          Complete the guided onboarding flow or select a demo student profile to generate
          personalized career recommendations, a roadmap, and your first free learning resource.
        </p>
        <div className="foundation-route__actions">
          <Link to="/onboarding" className="cta-button cta-button--primary">
            <span>Begin Your Journey</span>
            <span className="cta-button__arrow">
              <ArrowRightIcon />
            </span>
          </Link>
          <Link to="/demo" className="cta-button cta-button--secondary">
            <span>Explore Demo</span>
          </Link>
        </div>
      </section>
    );
  }

  const firstResource = plan?.firstLearningResource ?? null;
  const firstResourceStatus = firstResource
    ? progress.resourceStatuses[firstResource.id] ?? 'not_started'
    : 'not_started';
  const { completedCount: completedMilestoneCount, firstIncompleteId, completedIds } = summarizeRoadmapProgress(
    plan?.roadmap ?? [],
    progress.completedMilestoneIds,
  );

  return (
    <WorkspaceShell
      session={session}
      plan={plan}
      loading={loading}
      fallbackNotice={fallbackNotice}
      onRegenerate={regenerate}
      onSwitchToPersonal={switchToPersonal}
    >
      <section aria-labelledby="dashboard-heading">
        <header className="ws-page-header">
          <h1
            id="dashboard-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="ws-title"
          >
            Career Overview
          </h1>
          <p className="ws-subtitle">
            {plan
              ? 'Compare your three tailored career directions, confirm your path, and start with your first free learning step.'
              : 'Analyzing your academic background, existing skills, interests, and weekly pace.'}
          </p>
        </header>

        {loading && !plan && (
          <div className="ws-loading" role="status" aria-live="polite">
            <div className="ws-loading__bar" />
            <p className="ws-loading__title">
              Generating personalized career recommendations and learning roadmap…
            </p>
            <p className="ws-loading__meta">
              Evaluating your discipline, skills, priorities, and free educational resources.
            </p>
          </div>
        )}

        {error && !loading && !plan && (
          <div className="ws-error-box" role="alert">
            <h2 className="ws-error-box__title">Unable to load live career recommendations</h2>
            <p className="ws-error-box__copy">{error}</p>
            <div className="ws-error-box__actions">
              <button
                type="button"
                className="cta-button cta-button--primary"
                onClick={regenerate}
              >
                Retry Analysis
              </button>
              <Link to="/demo" className="nav-ghost-button">
                Preview Demo Mode
              </Link>
            </div>
          </div>
        )}

        {plan && activeCareer && (
          <div className="overview-stack">
            <CareerSelectorSection
              plan={plan}
              activeCareer={activeCareer}
              loading={loading}
              onSelectCareer={selectCareer}
            />

            {firstResource && (
              <section className="first-resource-panel" aria-labelledby="first-resource-heading">
                <LearningResourceContent
                  resource={firstResource}
                  status={firstResourceStatus}
                  onUpdateStatus={updateResourceStatus}
                  placement="overview"
                />
              </section>
            )}

            <section className="overview-section" aria-label="Roadmap preview">
              <div className="overview-section__head">
                <h2 className="ws-section-label">
                  Personalized roadmap ({completedMilestoneCount} of {plan.roadmap.length} milestones completed)
                </h2>
                <Link to="/roadmap" className="ws-inline-link">
                  Open full Career Roadmap →
                </Link>
              </div>

              <ol className="roadmap-preview-list">
                {plan.roadmap.slice(0, ROADMAP_PREVIEW_COUNT).map((milestone) => {
                  const isDone = completedIds.has(milestone.id);
                  const isCurrent = !isDone && milestone.id === firstIncompleteId;

                  return (
                    <li
                      key={milestone.id}
                      className={`roadmap-preview-item${
                        isDone ? ' roadmap-preview-item--done' : isCurrent ? ' roadmap-preview-item--current' : ''
                      }`}
                    >
                      <span className="roadmap-preview-item__order">
                        0{milestone.order}
                      </span>
                      <div className="roadmap-preview-item__body">
                        <div className="roadmap-preview-item__top">
                          <span className="roadmap-preview-item__title">
                            {milestone.title}
                          </span>
                          <span className="roadmap-preview-item__meta">
                            {isDone ? 'Completed' : isCurrent ? 'Current' : 'Upcoming'} ·{' '}
                            {milestone.estimatedDuration}
                          </span>
                        </div>
                        <p className="roadmap-preview-item__summary">{milestone.summary}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="dashboard-foundation-note" aria-label="Readiness evaluation">
              <div className="overview-section__head">
                <h2 className="dashboard-foundation-note__title">
                  Internships & Entry-Role Readiness
                </h2>
                <Link to="/jobs" className="ws-inline-link">
                  Open Readiness Check →
                </Link>
              </div>
              <p className="dashboard-foundation-note__copy">
                Benchmark your applied domain reasoning for {activeCareer.title}, uncover specific skill gaps, and get concrete preparation tasks alongside real internship portals.
              </p>
            </section>
          </div>
        )}
      </section>
    </WorkspaceShell>
  );
}
