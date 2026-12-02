import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';

export function RoadmapPage() {
  const {
    session,
    plan,
    loading,
    error,
    fallbackNotice,
    progress,
    regenerate,
    toggleMilestone,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  useEffect(() => {
    document.title = 'Career Roadmap — CareerOS';
  }, []);

  const activeCareer =
    plan?.recommendations.find((rec) => rec.id === plan.selectedCareerId) ??
    plan?.recommendations[0] ??
    null;

  const completedCount = plan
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
      <section aria-labelledby="roadmap-heading">
        {!session.profile ? (
          <div className="ws-empty-state">
            <h1
              id="roadmap-heading"
              data-route-heading="true"
              tabIndex={-1}
              className="ws-title"
            >
              No career roadmap yet.
            </h1>
            <p className="ws-subtitle">
              Complete onboarding or load a demo student profile to generate a sequential
              roadmap tailored to your learning pace.
            </p>
            <div className="ws-error-box__actions">
              <Link to="/onboarding" className="cta-button cta-button--primary">
                Begin Your Journey
              </Link>
              <Link to="/demo" className="cta-button cta-button--secondary">
                Explore Demo
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="ws-page-header ws-page-header--split">
              <div>
                <p className="ws-eyebrow">
                  {activeCareer ? activeCareer.title : 'Career Roadmap'}
                </p>
                <h1
                  id="roadmap-heading"
                  data-route-heading="true"
                  tabIndex={-1}
                  className="ws-title"
                >
                  Sequential Career Roadmap
                </h1>
                <p className="ws-subtitle">
                  {plan
                    ? `${completedCount} of ${plan.roadmap.length} milestones completed · Calibrated to your schedule and background.`
                    : 'Preparing your personalized milestones…'}
                </p>
              </div>

              <Link to="/dashboard" className="nav-ghost-button">
                Switch career on Overview
              </Link>
            </header>

            {loading && !plan && (
              <div className="ws-loading" role="status" aria-live="polite">
                <div className="ws-loading__bar" />
                <p className="ws-loading__title">Building your career roadmap…</p>
              </div>
            )}

            {error && !loading && !plan && (
              <div className="ws-error-box" role="alert">
                <p className="ws-error-box__copy">{error}</p>
                <button
                  type="button"
                  className="cta-button cta-button--primary"
                  onClick={regenerate}
                >
                  Retry Generation
                </button>
              </div>
            )}

            {plan && (
              <ol className="timeline">
                {plan.roadmap.map((milestone) => {
                  const isCompleted = progress.completedMilestoneIds.includes(
                    milestone.id,
                  );
                  const isCurrent = !isCompleted && milestone.id === firstIncompleteId;
                  const statusLabel = isCompleted
                    ? 'Completed'
                    : isCurrent
                      ? 'Current milestone'
                      : 'Upcoming';

                  return (
                    <li
                      key={milestone.id}
                      className={`timeline-item${
                        isCompleted
                          ? ' timeline-item--completed'
                          : isCurrent
                            ? ' timeline-item--current'
                            : ''
                      }`}
                    >
                      <span className="timeline-item__node" aria-hidden="true">
                        {isCompleted ? '✓' : milestone.order}
                      </span>

                      <div className="timeline-item__card">
                        <div className="timeline-item__top">
                          <div className="timeline-item__meta-group">
                            <span className="timeline-item__phase">
                              {milestone.phaseLabel}
                            </span>
                            <span className="timeline-item__status">{statusLabel}</span>
                          </div>
                          <span className="timeline-item__duration">
                            {milestone.estimatedDuration}
                          </span>
                        </div>

                        <h2 className="timeline-item__title">{milestone.title}</h2>
                        <p className="timeline-item__summary">{milestone.summary}</p>

                        <div className="timeline-item__details">
                          <div>
                            <h3 className="career-detail-block__label">
                              Skills to acquire
                            </h3>
                            <ul className="ws-tag-list">
                              {milestone.skillsToAcquire.map((skill) => (
                                <li key={skill} className="ws-tag">
                                  {skill}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="career-detail-block__label">
                              Practical activities
                            </h3>
                            <ul className="timeline-activities">
                              {milestone.practicalActivities.map((activity) => (
                                <li key={activity}>{activity}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="timeline-item__actions">
                          <button
                            type="button"
                            aria-pressed={isCompleted}
                            className={`timeline-toggle-btn${
                              isCompleted ? ' timeline-toggle-btn--done' : ''
                            }`}
                            onClick={() => toggleMilestone(milestone.id)}
                          >
                            {isCompleted ? 'Completed ✓' : 'Mark milestone complete'}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </section>
    </WorkspaceShell>
  );
}
