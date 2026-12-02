import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  formatAspirationSummary,
  formatDisciplineSummary,
  formatSkillsSummary,
} from '../components/onboarding/OnboardingSummary';
import { WorkspaceShell } from '../components/workspace/WorkspaceShell';
import { getEducationLabel, getLearningTimeLabel } from '../data/onboardingConfig';
import { useActiveCareerIntelligence } from '../hooks/useActiveCareerIntelligence';
import { getAllInterests, getAllPriorities } from '../utils/profileValidation';

export function ProfilePage() {
  const {
    session,
    plan,
    loading,
    fallbackNotice,
    regenerate,
    switchToPersonal,
  } = useActiveCareerIntelligence();

  useEffect(() => {
    document.title = 'My Profile — CareerOS';
  }, []);

  if (!session.profile) {
    return (
      <WorkspaceShell
        session={session}
        plan={plan}
        loading={loading}
        fallbackNotice={fallbackNotice}
        onRegenerate={regenerate}
        onSwitchToPersonal={switchToPersonal}
      >
        <section aria-labelledby="profile-heading" className="ws-empty-state">
          <h1
            id="profile-heading"
            data-route-heading="true"
            tabIndex={-1}
            className="ws-title"
          >
            No active profile loaded.
          </h1>
          <p className="ws-subtitle">
            Complete onboarding or select a demo student profile to review your saved
            background.
          </p>
          <div className="ws-error-box__actions">
            <Link to="/onboarding" className="cta-button cta-button--primary">
              Begin Your Journey
            </Link>
            <Link to="/demo" className="cta-button cta-button--secondary">
              Explore Demo
            </Link>
          </div>
        </section>
      </WorkspaceShell>
    );
  }

  const { profile, mode, accessMode, accountUserName, demoPersonaTitle, storageAvailable } =
    session;
  const interests = getAllInterests(profile);
  const priorities = getAllPriorities(profile);

  return (
    <WorkspaceShell
      session={session}
      plan={plan}
      loading={loading}
      fallbackNotice={fallbackNotice}
      onRegenerate={regenerate}
      onSwitchToPersonal={switchToPersonal}
    >
      <section aria-labelledby="profile-heading">
        <header className="ws-page-header ws-page-header--split">
          <div>
            <p className="ws-eyebrow">
              {mode === 'demo'
                ? `Demo Profile · ${demoPersonaTitle ?? 'Preview'}`
                : accessMode === 'registered'
                  ? `Registered Account · ${accountUserName ?? 'Synced'}`
                  : 'Guest Profile · Local Session'}
            </p>
            <h1
              id="profile-heading"
              data-route-heading="true"
              tabIndex={-1}
              className="ws-title"
            >
              Student Profile
            </h1>
            <p className="ws-subtitle">
              {mode === 'demo'
                ? 'Sample profile data kept strictly separate from guest and registered accounts.'
                : accessMode === 'registered'
                  ? 'Synced to your Neon-backed account database. Editing any answer updates recommendations.'
                  : storageAvailable
                    ? 'Saved locally in your browser without registration. Create an account anytime to persist permanently.'
                    : 'Active in your current session.'}
            </p>
          </div>

          <div className="dashboard-header__actions">
            {mode === 'personal' ? (
              <>
                <Link
                  to="/onboarding?view=summary"
                  className="cta-button cta-button--secondary dashboard-compact-cta"
                >
                  Edit Answers
                </Link>
                {accessMode === 'guest' && (
                  <Link
                    to="/auth?mode=register"
                    className="cta-button cta-button--primary dashboard-compact-cta"
                  >
                    Save to Account
                  </Link>
                )}
              </>
            ) : (
              <Link
                to="/demo"
                className="cta-button cta-button--secondary dashboard-compact-cta"
              >
                Switch Demo Profile
              </Link>
            )}
          </div>
        </header>

        <dl className="summary-list">
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Education level</dt>
            <dd className="summary-list__value">
              {getEducationLabel(profile.educationLevel, profile.educationCustom)}
            </dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Academic discipline</dt>
            <dd className="summary-list__value">{formatDisciplineSummary(profile)}</dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Academic stage</dt>
            <dd className="summary-list__value">{profile.academicStage ?? 'Not specified'}</dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Interests</dt>
            <dd className="summary-list__value">{interests.join(', ')}</dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Existing skills</dt>
            <dd className="summary-list__value">{formatSkillsSummary(profile)}</dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Career aspirations</dt>
            <dd className="summary-list__value">{formatAspirationSummary(profile)}</dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Learning time</dt>
            <dd className="summary-list__value">
              {getLearningTimeLabel(profile.learningTime)}
            </dd>
          </div>
          <div className="summary-list__row summary-list__row--readonly">
            <dt className="summary-list__label">Career priorities</dt>
            <dd className="summary-list__value">{priorities.join(', ')}</dd>
          </div>
        </dl>
      </section>
    </WorkspaceShell>
  );
}
