import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/BrandMark';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';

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

  const careerSelectorId = useId();
  const [focusedCareerId, setFocusedCareerId] = useState<string | null>(null);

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

  const tabId = (index: number) => `${careerSelectorId}-tab-${index}`;
  const panelId = (index: number) => `${careerSelectorId}-panel-${index}`;
  const activeCareerIndex = plan && activeCareer ? plan.recommendations.indexOf(activeCareer) : -1;
  const tabStopCareerId = plan?.recommendations.some(({ id }) => id === focusedCareerId)
    ? focusedCareerId
    : activeCareer?.id;

  const firstResource = plan?.firstLearningResource ?? null;
  const firstResourceStatus = firstResource
    ? progress.resourceStatuses[firstResource.id] ?? 'not_started'
    : 'not_started';

  const completedMilestoneCount = plan
    ? plan.roadmap.filter((m) => progress.completedMilestoneIds.includes(m.id)).length
    : 0;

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
            {/* 1. Three Recommended Careers Selector */}
            <section className="overview-section" aria-label="Recommended career options">
              <div className="overview-section__head">
                <h2 className="ws-section-label">Recommended career directions (select to switch roadmap)</h2>
                {loading && <span className="ws-updating-label">Updating roadmap…</span>}
              </div>

              <div
                className="career-selector-grid"
                role="tablist"
                aria-label="Career recommendations"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setFocusedCareerId(null);
                }}
              >
                {plan.recommendations.map((rec, idx) => {
                  const isSelected = rec.id === activeCareer.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      role="tab"
                      id={tabId(idx)}
                      aria-controls={panelId(idx)}
                      aria-selected={isSelected}
                      aria-disabled={loading || undefined}
                      tabIndex={rec.id === tabStopCareerId ? 0 : -1}
                      className={`career-tab${isSelected ? ' career-tab--selected' : ''}`}
                      onFocus={() => setFocusedCareerId(rec.id)}
                      onKeyDown={(event) => {
                        if (
                          (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
                          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
                        ) return;

                        event.preventDefault();
                        const direction = event.key === 'ArrowLeft' ? -1 : 1;
                        const count = plan.recommendations.length;
                        const nextIndex = (idx + direction + count) % count;
                        event.currentTarget.ownerDocument.getElementById(tabId(nextIndex))?.focus();
                      }}
                      onClick={() => {
                        if (!loading) selectCareer(rec.id);
                      }}
                    >
                      <span className="career-tab__index">0{idx + 1}</span>
                      <span className="career-tab__title">{rec.title}</span>
                      <span className="career-tab__fit">{rec.disciplineFit}</span>
                    </button>
                  );
                })}
              </div>

              {plan.recommendations.map((rec, idx) => rec.id !== activeCareer.id && (
                <div key={rec.id} id={panelId(idx)} role="tabpanel" aria-labelledby={tabId(idx)} hidden />
              ))}
              <div
                className="career-detail-panel"
                id={panelId(activeCareerIndex)}
                role="tabpanel"
                aria-labelledby={tabId(activeCareerIndex)}
                tabIndex={0}
              >
                <div className="career-detail-panel__header">
                  <div>
                    <p className="ws-eyebrow">Active career path</p>
                    <h3 className="career-detail-panel__title">{activeCareer.title}</h3>
                  </div>
                  <span className="career-detail-panel__fit">{activeCareer.disciplineFit}</span>
                </div>

                <div className="career-detail-grid">
                  <div className="career-detail-block">
                    <h4 className="career-detail-block__label">Why this suits you</h4>
                    <p className="career-detail-block__text">{activeCareer.whyItSuitsYou}</p>
                  </div>

                  <div className="career-detail-block">
                    <h4 className="career-detail-block__label">Recommended path</h4>
                    <p className="career-detail-block__text">
                      {plan.recommendedCareerPathSummary}
                    </p>
                  </div>
                </div>

                <div className="next-step-callout">
                  <span className="next-step-callout__label">Immediate next step</span>
                  <p className="next-step-callout__text">{plan.immediateNextStep}</p>
                </div>

                <div className="career-meta-split">
                  <div>
                    <h4 className="career-detail-block__label">Required skills</h4>
                    <ul className="ws-tag-list">
                      {activeCareer.requiredSkills.map((skill) => (
                        <li key={skill} className="ws-tag">
                          {skill}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="career-detail-block__label">Qualifications & trajectory</h4>
                    <p className="career-detail-block__text">{activeCareer.qualifications}</p>
                    <p className="career-detail-block__subtext">{activeCareer.outlookSummary}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Primary Product Feature: First Genuinely Free Learning Resource */}
            {firstResource && (
              <section className="first-resource-panel" aria-labelledby="first-resource-heading">
                <div className="first-resource-panel__top">
                  <div>
                    <p className="ws-eyebrow ws-eyebrow--amber">
                      Start here · First free learning resource
                    </p>
                    <h2 id="first-resource-heading" className="first-resource-panel__title">
                      {firstResource.title}
                    </h2>
                    <p className="first-resource-panel__platform">
                      {firstResource.platform} · {firstResource.costLabel} · {firstResource.estimatedDuration}
                    </p>
                  </div>

                  <span className={`resource-status resource-status--${firstResourceStatus}`}>
                    {firstResourceStatus === 'completed'
                      ? 'Completed'
                      : firstResourceStatus === 'in_progress'
                        ? 'In progress'
                        : 'Ready to start'}
                  </span>
                </div>

                <p className="first-resource-panel__reason">{firstResource.reasonRecommended}</p>

                <div className="first-resource-panel__skills">
                  <span className="career-detail-block__label">Skills covered</span>
                  <ul className="ws-tag-list">
                    {firstResource.skillsCovered.map((skill) => (
                      <li key={skill} className="ws-tag">
                        {skill}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="first-resource-panel__actions">
                  <a
                    href={firstResource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cta-button cta-button--primary"
                    onClick={() => {
                      if (firstResourceStatus === 'not_started') {
                        updateResourceStatus(firstResource.id, 'in_progress');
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
                      updateResourceStatus(
                        firstResource.id,
                        firstResourceStatus === 'completed' ? 'in_progress' : 'completed',
                      )
                    }
                  >
                    {firstResourceStatus === 'completed'
                      ? 'Completed ✓'
                      : 'Mark as Completed'}
                  </button>

                  <Link to="/learn" className="ws-inline-link">
                    All learning resources →
                  </Link>
                </div>
              </section>
            )}

            {/* 3. Concise Roadmap Preview Strip */}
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
                {plan.roadmap.slice(0, 3).map((milestone) => {
                  const isDone = progress.completedMilestoneIds.includes(milestone.id);
                  const firstIncompleteId = plan.roadmap.find(
                    (m) => !progress.completedMilestoneIds.includes(m.id),
                  )?.id;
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

            {/* 4. Internship & Job Readiness Entry */}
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
                Benchmark your applied domain reasoning for {activeCareer?.title ?? 'this path'}, uncover specific skill gaps, and get concrete preparation tasks alongside real internship portals.
              </p>
            </section>
          </div>
        )}
      </section>
    </WorkspaceShell>
  );
}
