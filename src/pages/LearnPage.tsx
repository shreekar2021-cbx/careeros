import { useEffect } from 'react';
import { LearningResourceContent } from '../components/workspace/LearningResourceContent';
import { WorkspaceEmptyState, WorkspacePlanStatus } from '../components/workspace/WorkspacePlanStates';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import type { LearningResource } from '../types/careerIntelligence';

export function LearnPage() {
  const {
    session,
    plan,
    activeCareer,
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

  const renderResourceCard = (resource: LearningResource, featured: boolean) => {
    const status = progress.resourceStatuses[resource.id] ?? 'not_started';
    return (
      <article
        key={resource.id}
        className={featured ? 'first-resource-panel' : 'learn-resource-row'}
      >
        <LearningResourceContent
          resource={resource}
          status={status}
          placement={featured ? 'featured' : 'supporting'}
          onUpdateStatus={updateResourceStatus}
        />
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
          <WorkspaceEmptyState
            headingId="learn-heading"
            title="No learning resources loaded."
            description="Complete onboarding or load a demo student profile to receive curated free learning resources tailored to your path."
          />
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

            {!plan && (
              <WorkspacePlanStatus
                loading={loading}
                loadingLabel="Curating verified free learning resources…"
                error={error}
                retryLabel="Retry"
                onRetry={regenerate}
              />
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
