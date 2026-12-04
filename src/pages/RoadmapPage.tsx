import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceEmptyState, WorkspacePlanStatus } from '../components/workspace/WorkspacePlanStates';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import { summarizeRoadmapProgress } from '../utils/roadmapProgress';

export function RoadmapPage() {
  const {
    session,
    plan,
    activeCareer,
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

  const { completedCount, firstIncompleteId, completedIds } = summarizeRoadmapProgress(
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
      <section aria-labelledby="roadmap-heading">
        {!session.profile ? (
          <WorkspaceEmptyState
            headingId="roadmap-heading"
            title="No career roadmap yet."
            description="Complete onboarding or load a demo student profile to generate a sequential roadmap tailored to your learning pace."
          />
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

            {!plan && (
              <WorkspacePlanStatus
                loading={loading}
                loadingLabel="Building your career roadmap…"
                error={error}
                retryLabel="Retry Generation"
                onRetry={regenerate}
              />
            )}

            {plan && (
              <ol className="timeline">
                {plan.roadmap.map((milestone) => {
                  const isCompleted = completedIds.has(milestone.id);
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
