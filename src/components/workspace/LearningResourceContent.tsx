import { Link } from 'react-router-dom';
import type { LearningResource, ResourceProgressStatus } from '../../types/careerIntelligence';

const RESOURCE_STATUS_LABELS: Record<ResourceProgressStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  not_started: 'Not started',
};

interface LearningResourceContentProps {
  resource: LearningResource;
  status: ResourceProgressStatus;
  placement: 'overview' | 'featured' | 'supporting';
  onUpdateStatus: (resourceId: string, status: ResourceProgressStatus) => void;
}

export function LearningResourceContent({
  resource,
  status,
  placement,
  onUpdateStatus,
}: LearningResourceContentProps) {
  const featured = placement !== 'supporting';
  const overview = placement === 'overview';
  const completed = status === 'completed';
  return (
    <>
      <div className="first-resource-panel__top">
        <div>
          <p className={`ws-eyebrow${featured ? ' ws-eyebrow--amber' : ''}`}>
            {featured ? 'Start here · First free learning resource' : 'Follow-on free resource'}
          </p>
          <h2 id={overview ? 'first-resource-heading' : undefined} className="first-resource-panel__title">
            {resource.title}
          </h2>
          <p className="first-resource-panel__platform">
            {resource.platform} · {resource.costLabel} · {resource.estimatedDuration}
          </p>
        </div>

        <span className={`resource-status resource-status--${status}`}>
          {overview && status === 'not_started' ? 'Ready to start' : RESOURCE_STATUS_LABELS[status]}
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
              onUpdateStatus(resource.id, 'in_progress');
            }
          }}
        >
          <span>Start Learning</span>
          <span className="cta-button__arrow">↗</span>
        </a>

        <button
          type="button"
          aria-pressed={overview ? undefined : completed}
          className={featured ? 'cta-button cta-button--secondary' : 'nav-ghost-button'}
          onClick={() =>
            onUpdateStatus(
              resource.id,
              completed ? 'in_progress' : 'completed',
            )
          }
        >
          {completed ? 'Completed ✓' : 'Mark as Completed'}
        </button>

        {overview ? (
          <Link to="/learn" className="ws-inline-link">
            All learning resources →
          </Link>
        ) : (
          <span className="learn-url-preview">{resource.url}</span>
        )}
      </div>
    </>
  );
}
