import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import type { LearningResource } from '../types/careerIntelligence';

export function LearnPage() {
  const {
    session,
    plan,
    loading,
    error,
    fallbackNotice,
    progress,
    regenerate,
    updateResourceStatus,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  useEffect(() => {
    document.title = 'Learning Resources — CareerOS';
  }, []);

  const activeCareer =
    plan?.recommendations.find((rec) => rec.id === plan.selectedCareerId) ??
    plan?.recommendations[0] ??
    null;

  const renderResourceCard = (resource: LearningResource, featured: boolean) => {
    const status = progress.resourceStatuses[resource.id] ?? 'not_started';
    return (
      <article
        key={resource.id}
        className={featured ? 'first-resource-panel' : 'learn-resource-row'}
      >
        <div className="first-resource-panel__top">
          <div>
            <p className={`ws-eyebrow${featured ? ' ws-eyebrow--amber' : ''}`}>
              {featured
                ? 'Start here · First free learning resource'
                : 'Follow-on free resource'}
            </p>
            <h2 className="first-resource-panel__title">{resource.title}</h2>
            <p className="first-resource-panel__platform">
              {resource.platform} · {resource.costLabel} · {resource.estimatedDuration}
            </p>
          </div>

          <span className={`resource-status resource-status--${status}`}>
            {status === 'completed'
              ? 'Completed'
              : status === 'in_progress'
                ? 'In progress'
                : 'Not started'}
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
            className={`cta-button ${featured ? 'cta-button--primary' : 'cta-button--secondary'}`}
            onClick={() => {
              if (status === 'not_started') {
                updateResourceStatus(resource.id, 'in_progress');
              }
            }}
          >
            <span>Start Learning</span>
            <span className="cta-button__arrow">↗</span>
          </a>

          <button
            type="button"
            aria-pressed={status === 'completed'}
            className={
              featured ? 'cta-button cta-button--secondary' : 'nav-ghost-button'
            }
            onClick={() =>
              updateResourceStatus(
                resource.id,
                status === 'completed' ? 'in_progress' : 'completed',
              )
            }
          >
            {status === 'completed' ? 'Completed ✓' : 'Mark as Completed'}
          </button>

          <span className="learn-url-preview">{resource.url}</span>
        </div>
      </article>
    );
  };

  return (
    <WorkspaceShell
      session={session}
      plan={plan}
      loading={loading}
      fallbackNotice={fallbackNotice}
      onRegenerate={regenerate}
      onSwitchToPersonal={switchToPersonal}
    >
      <section aria-labelledby="learn-heading">
        {!session.profile ? (
          <div className="ws-empty-state">
            <h1
              id="learn-heading"
              data-route-heading="true"
              tabIndex={-1}
              className="ws-title"
            >
              No learning resources loaded.
            </h1>
            <p className="ws-subtitle">
              Complete onboarding or load a demo student profile to receive curated free
              learning resources tailored to your path.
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
            <header className="ws-page-header">
              <p className="ws-eyebrow">
                {activeCareer ? activeCareer.title : 'Learning Resources'}
              </p>
              <h1
                id="learn-heading"
                data-route-heading="true"
                tabIndex={-1}
                className="ws-title"
              >
                Free Learning Resources
              </h1>
              <p className="ws-subtitle">
                Start with your recommended first resource, track completion, and continue
                into follow-on free materials as you progress along your roadmap.
              </p>
            </header>

            {loading && !plan && (
              <div className="ws-loading" role="status" aria-live="polite">
                <div className="ws-loading__bar" />
                <p className="ws-loading__title">
                  Curating verified free learning resources…
                </p>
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
                  Retry
                </button>
              </div>
            )}

            {plan && (
              <div className="learn-stack">
                {renderResourceCard(plan.firstLearningResource, true)}

                {plan.supportingResources.length > 0 && (
                  <div className="learn-supporting">
                    <h2 className="ws-section-label">
                      Next free resources along your path
                    </h2>
                    <div className="learn-supporting-list">
                      {plan.supportingResources.map((res) =>
                        renderResourceCard(res, false),
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </WorkspaceShell>
  );
}
