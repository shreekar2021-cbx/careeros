import { Link } from 'react-router-dom';
import type { ReadinessEvaluationResult } from '../../types/readiness';

interface ReadinessReportViewProps {
  result: ReadinessEvaluationResult;
}

export function ReadinessReportView({ result }: ReadinessReportViewProps) {
  return (
    <div className="readiness-report">
      <section className="readiness-summary-block" aria-label="Readiness summary">
        <div className="readiness-summary-block__head">
          <span className="career-detail-block__label">Assessed standing</span>
          <span className="readiness-band">{result.readinessBand}</span>
        </div>
        <p className="readiness-summary-block__copy">{result.summary}</p>
      </section>

      <div className="readiness-columns">
        <section className="readiness-panel" aria-label="Demonstrated strengths">
          <h2 className="career-detail-block__label">Demonstrated Strengths</h2>
          {result.verifiedStrengths.length > 0 ? (
            <ul className="readiness-bullets">
              {result.verifiedStrengths.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="ws-subtitle">No strengths demonstrated in this attempt.</p>
          )}
        </section>

        <section className="readiness-panel" aria-label="Targeted skill gaps">
          <h2 className="career-detail-block__label">Skill Gaps to Close</h2>
          <ul className="readiness-bullets readiness-bullets--gaps">
            {result.skillGaps.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <section className="overview-section" aria-label="Preparation recommendations">
        <div className="overview-section__head">
          <h2 className="ws-section-label">Actionable Preparation Plan</h2>
          <Link to="/roadmap" className="ws-inline-link">
            Review Career Roadmap →
          </Link>
        </div>
        <ol className="readiness-prep-list">
          {result.preparationActions.map((action, index) => (
            <li key={action} className="readiness-prep-item">
              <span className="roadmap-preview-item__order">
                0{index + 1}
              </span>
              <span>{action}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="overview-section" aria-label="Question review">
        <h2 className="ws-section-label">Diagnostic Review</h2>
        <div className="readiness-review-list">
          {result.questionFeedback.map((entry) => (
            <article key={entry.questionId} className="readiness-review-item">
              <div className="readiness-review-item__head">
                <span className="readiness-review-item__topic">
                  {entry.topic}
                </span>
                <span
                  className={`readiness-review-status${
                    entry.isStrong
                      ? ' readiness-review-status--strong'
                      : ' readiness-review-status--gap'
                  }`}
                >
                  {entry.isStrong ? 'Sound judgment' : 'Area to strengthen'}
                </span>
              </div>
              <p className="readiness-review-item__prompt">{entry.prompt}</p>
              <p className="readiness-review-item__choice">
                Selected: {entry.selectedOption}
              </p>
              <p className="readiness-review-item__feedback">
                {entry.assessment}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="overview-section" aria-label="Discovery portals">
        <div className="overview-section__head">
          <h2 className="ws-section-label">
            Where to Search Internships & Entry-Level Roles
          </h2>
          <span className="ws-context__source">
            External search portals (verify active deadlines on host sites)
          </span>
        </div>

        <div className="readiness-platforms">
          {result.discoveryPlatforms.map((platform) => (
            <article key={platform.id} className="readiness-platform-card">
              <div className="readiness-platform-card__head">
                <h3 className="readiness-platform-card__title">
                  {platform.name}
                </h3>
                <a
                  href={platform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${platform.name} in a new tab`}
                  className="ws-inline-link"
                >
                  Open portal ↗
                </a>
              </div>
              <p className="readiness-platform-card__focus">{platform.focus}</p>
              <p className="readiness-platform-card__how">
                Strategy: {platform.howToUse}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
