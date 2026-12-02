import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/BrandMark';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import {
  evaluateCareerReadinessAnswers,
  generateCareerReadinessQuiz,
} from '../services/readinessClient';
import {
  loadReadinessResult,
  subscribeReadinessStorage,
} from '../storage/readinessStorage';
import { getActiveRegisteredUser } from '../storage/accountScope';
import type {
  ReadinessAssessmentQuiz,
  ReadinessEvaluationResult,
} from '../types/readiness';

export function JobsPage() {
  const {
    session,
    plan,
    loading,
    fallbackNotice,
    progress,
    selectCareer,
    regenerate,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  const activeCareer =
    plan?.recommendations.find((rec) => rec.id === plan.selectedCareerId) ??
    plan?.recommendations[0] ??
    null;
  const profileId = session.profile?.id;
  const careerId = activeCareer?.id;
  const assessmentKey = JSON.stringify([session.mode, session.accountUserId, profileId, careerId]);
  const readSavedResult = useCallback(() => {
    if (!profileId || !careerId) return null;
    if (session.mode === 'personal' && session.accountUserId !== (getActiveRegisteredUser()?.id ?? null)) return null;
    return loadReadinessResult(session.mode, profileId, careerId);
  }, [careerId, profileId, session.accountUserId, session.mode]);

  const [stateKey, setStateKey] = useState(assessmentKey);
  const [savedResult, setSavedResult] = useState<ReadinessEvaluationResult | null>(readSavedResult);
  const [quiz, setQuiz] = useState<ReadinessAssessmentQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [stageLoading, setStageLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assessmentRequest = useRef<AbortController | null>(null);

  if (stateKey !== assessmentKey) {
    setStateKey(assessmentKey);
    setSavedResult(readSavedResult());
    setQuiz(null);
    setAnswers({});
    setError(null);
    setStageLoading(false);
    setEvaluating(false);
  }

  useEffect(() => {
    document.title = activeCareer
      ? `Internships & Jobs (${activeCareer.title}) — CareerOS`
      : 'Internships & Jobs — CareerOS';
  }, [activeCareer]);

  useEffect(() => {
    const unsubscribe = subscribeReadinessStorage(() => setSavedResult(readSavedResult()));
    return () => {
      assessmentRequest.current?.abort();
      unsubscribe();
    };
  }, [readSavedResult]);

  if (!session.profile) {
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

  const completedMilestoneTitles = plan
    ? plan.roadmap
        .filter((m) => progress.completedMilestoneIds.includes(m.id))
        .map((m) => m.title)
    : [];

  const handleStartAssessment = async () => {
    if (!session.profile || !activeCareer) return;
    assessmentRequest.current?.abort();
    const controller = new AbortController();
    assessmentRequest.current = controller;
    setError(null);
    setStageLoading(true);
    setAnswers({});
    try {
      const nextQuiz = await generateCareerReadinessQuiz({
        mode: session.mode,
        profile: session.profile,
        career: activeCareer,
        completedMilestoneTitles,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setQuiz(nextQuiz);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate readiness questions right now.',
      );
    } finally {
      if (!controller.signal.aborted) setStageLoading(false);
    }
  };

  const handleSubmitAnswers = async () => {
    if (!session.profile || !activeCareer || !quiz) return;
    const missing = quiz.questions.some((q) => answers[q.id] === undefined);
    if (missing) {
      setError('Select an answer for each diagnostic question before evaluating.');
      return;
    }

    assessmentRequest.current?.abort();
    const controller = new AbortController();
    assessmentRequest.current = controller;
    setError(null);
    setEvaluating(true);
    try {
      const submission = quiz.questions.map((q) => ({
        questionId: q.id,
        selectedIndex: answers[q.id],
      }));

      const evaluated = await evaluateCareerReadinessAnswers({
        mode: session.mode,
        profile: session.profile,
        career: activeCareer,
        completedMilestoneTitles,
        quiz,
        answers: submission,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setSavedResult(evaluated);
      setQuiz(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not evaluate your responses right now.',
      );
    } finally {
      if (!controller.signal.aborted) setEvaluating(false);
    }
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
      <section aria-labelledby="jobs-heading">
        <header className="ws-page-header ws-page-header--split">
          <div>
            <p className="ws-eyebrow">Internships & Job Readiness</p>
            <h1
              id="jobs-heading"
              data-route-heading="true"
              tabIndex={-1}
              className="ws-title"
            >
              {activeCareer
                ? `Readiness evaluation for ${activeCareer.title}`
                : 'Domain readiness and opportunity discovery'}
            </h1>
            <p className="ws-subtitle">
              Assess applied domain reasoning across your discipline, surface specific
              skill gaps, prepare structured deliverables, and search verified internship
              and entry-level portals.
            </p>
          </div>

          {activeCareer && !quiz && savedResult && (
            <div className="dashboard-header__actions">
              <button
                type="button"
                className="cta-button cta-button--primary dashboard-compact-cta"
                onClick={() => void handleStartAssessment()}
                disabled={stageLoading}
              >
                <span>
                  {stageLoading ? 'Preparing questions…' : 'Retake Assessment'}
                </span>
                <span className="cta-button__arrow">
                  <ArrowRightIcon />
                </span>
              </button>
            </div>
          )}
        </header>

        {plan && plan.recommendations.length > 1 && !quiz && (
          <div className="readiness-career-switch">
            <span className="career-detail-block__label">Target career focus</span>
            <div className="career-tabs readiness-tabs" role="tablist">
              {plan.recommendations.map((rec, index) => {
                const isSelected = activeCareer?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`career-tab${isSelected ? ' career-tab--selected' : ''}`}
                    onClick={() => selectCareer(rec.id)}
                  >
                    <span className="career-tab__index">0{index + 1}</span>
                    <span className="career-tab__title">{rec.title}</span>
                    <span className="career-tab__fit">{rec.disciplineFit}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(loading || stageLoading || evaluating) && (
          <div className="ws-loading" role="status" aria-live="polite">
            <p className="ws-loading__title">
              {evaluating
                ? 'Evaluating domain reasoning and identifying preparation priorities…'
                : stageLoading
                  ? `Drafting career-specific scenarios for ${activeCareer?.title ?? 'your target role'}…`
                  : 'Loading active career context…'}
            </p>
            <div className="ws-loading__bar" />
          </div>
        )}

        {activeCareer && error && (
          <div className="ws-error-box" role="alert">
            <p className="ws-error-box__message">{error}</p>
          </div>
        )}

        {/* Active interactive readiness quiz */}
        {activeCareer && quiz && !evaluating && (
          <div className="readiness-quiz">
            <div className="readiness-quiz__intro">
              <p className="career-detail-block__label">
                {quiz.disciplineLabel} · {quiz.questions.length} diagnostic scenarios
              </p>
              <p className="ws-subtitle">{quiz.instructions}</p>
            </div>

            <ol className="readiness-question-list">
              {quiz.questions.map((question, qIndex) => (
                <li key={question.id} className="readiness-question-card">
                  <fieldset className="readiness-fieldset">
                    <legend className="readiness-question-legend">
                      <span className="readiness-question-meta">
                        0{qIndex + 1} · {question.topic}
                      </span>
                      <span className="readiness-question-prompt">
                        {question.prompt}
                      </span>
                    </legend>

                    <div className="q-list q-list--compact">
                      {question.options.map((optionText, optIndex) => {
                        const isSelected = answers[question.id] === optIndex;
                        return (
                          <button
                            key={optIndex}
                            type="button"
                            className={`q-row${isSelected ? ' q-row--selected' : ''}`}
                            aria-pressed={isSelected}
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [question.id]: optIndex,
                              }))
                            }
                          >
                            <span
                              className="q-row__indicator q-row__indicator--radio"
                              aria-hidden="true"
                            />
                            <span className="q-row__label">{optionText}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                </li>
              ))}
            </ol>

            <div className="readiness-quiz__actions">
              <button
                type="button"
                className="nav-ghost-button"
                onClick={() => {
                  setQuiz(null);
                  setError(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cta-button cta-button--primary"
                onClick={() => void handleSubmitAnswers()}
                disabled={evaluating}
              >
                <span>Evaluate Readiness & Skill Gaps</span>
                <span className="cta-button__arrow">
                  <ArrowRightIcon />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Evaluation report */}
        {activeCareer && !quiz && !stageLoading && !evaluating && savedResult && (
          <div className="readiness-report">
            <section className="readiness-summary-block" aria-label="Readiness summary">
              <div className="readiness-summary-block__head">
                <span className="career-detail-block__label">Assessed standing</span>
                <span className="readiness-band">{savedResult.readinessBand}</span>
              </div>
              <p className="readiness-summary-block__copy">{savedResult.summary}</p>
            </section>

            <div className="readiness-columns">
              <section className="readiness-panel" aria-label="Demonstrated strengths">
                <h2 className="career-detail-block__label">Demonstrated Strengths</h2>
                {savedResult.verifiedStrengths.length > 0 ? (
                  <ul className="readiness-bullets">
                    {savedResult.verifiedStrengths.map((item) => (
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
                  {savedResult.skillGaps.map((item) => (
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
                {savedResult.preparationActions.map((action, index) => (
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
                {savedResult.questionFeedback.map((entry) => (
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
                {savedResult.discoveryPlatforms.map((platform) => (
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
        )}

        {/* Initial state before first readiness run */}
        {!quiz && !stageLoading && !evaluating && !savedResult && activeCareer && (
          <div className="dashboard-foundation-note">
            <p className="dashboard-foundation-note__title">
              Ready to benchmark yourself for {activeCareer.title}?
            </p>
            <p className="dashboard-foundation-note__copy">
              Take a quick 4–5 scenario domain diagnostic tailored to{' '}
              <strong>{session.profile.academicDiscipline.label || 'your field'}</strong>{' '}
              ({completedMilestoneTitles.length} roadmap milestones completed). You will
              receive honest qualitative feedback on workflow judgment, skill gaps,
              preparation steps, and real opportunity search portals—never fabricated job
              postings or inflated readiness scores.
            </p>
            <div className="ws-error-box__actions">
              <button
                type="button"
                className="cta-button cta-button--primary"
                onClick={() => void handleStartAssessment()}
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
        )}
      </section>
    </WorkspaceShell>
  );
}
