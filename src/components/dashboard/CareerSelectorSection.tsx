import { useId, useState, type KeyboardEvent } from 'react';
import type {
  CareerIntelligencePlan,
  CareerRecommendation,
} from '../../types/careerIntelligence';

interface CareerSelectorSectionProps {
  plan: CareerIntelligencePlan;
  activeCareer: CareerRecommendation;
  loading: boolean;
  onSelectCareer: (careerId: string) => void;
}

export function CareerSelectorSection({
  plan,
  activeCareer,
  loading,
  onSelectCareer,
}: CareerSelectorSectionProps) {
  const careerSelectorId = useId();
  const [focusedCareerId, setFocusedCareerId] = useState<string | null>(null);

  const tabId = (index: number) => `${careerSelectorId}-tab-${index}`;
  const panelId = (index: number) => `${careerSelectorId}-panel-${index}`;
  const activeCareerIndex = plan.recommendations.indexOf(activeCareer);
  const tabStopCareerId = plan.recommendations.some(({ id }) => id === focusedCareerId)
    ? focusedCareerId
    : activeCareer.id;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const count = plan.recommendations.length;
    const nextIndex = (index + direction + count) % count;
    event.currentTarget.ownerDocument.getElementById(tabId(nextIndex))?.focus();
  };

  return (
    <section className="overview-section" aria-label="Recommended career options">
      <div className="overview-section__head">
        <h2 className="ws-section-label">
          Recommended career directions (select to switch roadmap)
        </h2>
        {loading && <span className="ws-updating-label">Updating roadmap…</span>}
      </div>

      <div
        className="career-selector-grid"
        role="tablist"
        aria-label="Career recommendations"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocusedCareerId(null);
          }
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
              onKeyDown={(event) => handleTabKeyDown(event, idx)}
              onClick={() => {
                if (!loading) onSelectCareer(rec.id);
              }}
            >
              <span className="career-tab__index">0{idx + 1}</span>
              <span className="career-tab__title">{rec.title}</span>
              <span className="career-tab__fit">{rec.disciplineFit}</span>
            </button>
          );
        })}
      </div>

      {plan.recommendations.map((rec, idx) =>
        rec.id !== activeCareer.id ? (
          <div key={rec.id} id={panelId(idx)} role="tabpanel" aria-labelledby={tabId(idx)} hidden />
        ) : null,
      )}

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
  );
}
