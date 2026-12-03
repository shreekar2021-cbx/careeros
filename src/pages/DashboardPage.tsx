import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/BrandMark';
import { CareerSelectorSection } from '../components/dashboard/CareerSelectorSection';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';

import type { LearningResource, ResourceProgressStatus } from '../types/careerIntelligence';

const ROADMAP_PREVIEW_COUNT = 3;

const RESOURCE_STATUS_LABELS: Record<ResourceProgressStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  not_started: 'Ready to start',
};

interface FirstLearningResourcePanelProps {
  resource: LearningResource;
  status: ResourceProgressStatus;
  onUpdateStatus: (resourceId: string, status: ResourceProgressStatus) => void;
}

function FirstLearningResourcePanel({
  resource,
  status,
  onUpdateStatus,
}: FirstLearningResourcePanelProps) {
  return (
    <section className="first-resource-panel" aria-labelledby="first-resource-heading">
      <div className="first-resource-panel__top">
        <div>
          <p className="ws-eyebrow ws-eyebrow--amber">
            Start here · First free learning resource
          </p>
          <h2 id="first-resource-heading" className="first-resource-panel__title">
            {resource.title}
          </h2>
          <p className="first-resource-panel__platform">
            {resource.platform} · {resource.costLabel} · {resource.estimatedDuration}
          </p>
        </div>

        <span className={`resource-status resource-status--${status}`}>
          {RESOURCE_STATUS_LABELS[status]}
        </span>
      </div>

      <p className="first-resource-panel__reason">{resource.reasonRecommended}</p>

      <div className="first-resource-panel__skills">
        <span className="career-detail-block__label">Skills covered</span>
        <ul className="ws-tag-list">
          {resource.skillsCovered.map((skill) => (
            <li key={skill} className="ws-tag">
              {skill}
            </li>
          ))}
        </ul>
      </div>

      <div className="first-resource-panel__actions">
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="cta-button cta-button--primary"
          onClick={() => {
            if (status === 'not_started') {
              onUpdateStatus(resource.id, 'in_progress');
            }
          }}
        >
          <span>Start Learning</span>
          <span className="cta-button__arrow">↗</span>
        </a>

        <button
          type="button"
          className="cta-button cta-button--secondary"
          onClick={() =>
            onUpdateStatus(
              resource.id,
              status === 'completed' ? 'in_progress' : 'completed',
            )
          }
        >
          {status === 'completed' ? 'Completed ✓' : 'Mark as Completed'}
        </button>

        <Link to="/learn" className="ws-inline-link">
          All learning resources →
        </Link>
      </div>
    </section>
  );
}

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
  const completedMilestoneCount = plan
    ? plan.roadmap.filter((m) => progress.completedMilestoneIds.includes(m.id)).length
    : 0;
  const firstIncompleteId = plan?.roadmap.find(
    (m) => !progress.completedMilestoneIds.includes(m.id),
  )?.id;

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
              <FirstLearningResourcePanel
                resource={firstResource}
                status={firstResourceStatus}
                onUpdateStatus={updateResourceStatus}
              />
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
                  const isDone = progress.completedMilestoneIds.includes(milestone.id);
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
