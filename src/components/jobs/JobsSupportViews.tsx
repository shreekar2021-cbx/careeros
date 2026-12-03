import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../BrandMark';

export function getLoadingStatusMessage(
  evaluating: boolean,
  stageLoading: boolean,
  activeCareerTitle?: string,
): string {
  if (evaluating) {
    return 'Evaluating domain reasoning and identifying preparation priorities…';
  }
  if (stageLoading) {
    return `Drafting career-specific scenarios for ${activeCareerTitle ?? 'your target role'}…`;
  }
  return 'Loading active career context…';
}

export function NoJobsProfileView() {
  return (
    <section className="foundation-route" aria-labelledby="jobs-heading">
      <p className="foundation-route__eyebrow">Internships & Jobs</p>
      <h1
        id="jobs-heading"
        data-route-heading="true"
        tabIndex={-1}
        className="foundation-route__title"
      >
        No active profile loaded.
      </h1>
      <p className="foundation-route__description">
        Complete your student assessment or choose a demo profile to unlock
        role-specific readiness evaluations and opportunity discovery guidance.
      </p>
      <div className="foundation-route__actions">
        <Link to="/onboarding" className="cta-button cta-button--primary">
          <span>Begin Guest Assessment</span>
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

interface ReadinessCareerSwitcherProps {
  recommendations: ReadonlyArray<{ id: string; title: string; disciplineFit: string }>;
  activeCareerId?: string;
  onSelectCareer: (careerId: string) => void;
}

export function ReadinessCareerSwitcher({
  recommendations,
  activeCareerId,
  onSelectCareer,
}: ReadinessCareerSwitcherProps) {
  return (
    <div className="readiness-career-switch">
      <span className="career-detail-block__label">Target career focus</span>
      <div className="career-tabs readiness-tabs" role="tablist">
        {recommendations.map((rec, index) => {
          const isSelected = activeCareerId === rec.id;
          return (
            <button
              key={rec.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`career-tab${isSelected ? ' career-tab--selected' : ''}`}
              onClick={() => onSelectCareer(rec.id)}
            >
              <span className="career-tab__index">0{index + 1}</span>
              <span className="career-tab__title">{rec.title}</span>
              <span className="career-tab__fit">{rec.disciplineFit}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ReadinessIntroCardProps {
  careerTitle: string;
  disciplineLabel: string;
  completedMilestoneCount: number;
  onStart: () => void;
}

export function ReadinessIntroCard({
  careerTitle,
  disciplineLabel,
  completedMilestoneCount,
  onStart,
}: ReadinessIntroCardProps) {
  return (
    <div className="dashboard-foundation-note">
      <p className="dashboard-foundation-note__title">
        Ready to benchmark yourself for {careerTitle}?
      </p>
      <p className="dashboard-foundation-note__copy">
        Take a quick 4–5 scenario domain diagnostic tailored to{' '}
        <strong>{disciplineLabel || 'your field'}</strong> ({completedMilestoneCount}{' '}
        roadmap milestones completed). You will receive honest qualitative feedback on
        workflow judgment, skill gaps, preparation steps, and real opportunity search
        portals—never fabricated job postings or inflated readiness scores.
      </p>
      <div className="ws-error-box__actions">
        <button
          type="button"
          className="cta-button cta-button--primary"
          onClick={onStart}
        >
          <span>Start Readiness Assessment</span>
          <span className="cta-button__arrow">
            <ArrowRightIcon />
          </span>
        </button>
        <Link to="/roadmap" className="cta-button cta-button--secondary">
          <span>View Career Roadmap</span>
        </Link>
      </div>
    </div>
  );
}
