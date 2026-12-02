import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon } from '../components/BrandMark';
import {
  formatAspirationSummary,
  formatDisciplineSummary,
} from '../components/onboarding/OnboardingSummary';
import { DEMO_PROFILES } from '../data/demoProfiles';
import { getEducationLabel, getLearningTimeLabel } from '../data/onboardingConfig';
import { selectDemoProfileSession } from '../storage/profileStorage';
import { getAllInterests } from '../utils/profileValidation';

const CINEMATIC_EASE = [0.22, 1, 0.36, 1] as const;

export function DemoPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    document.title = 'Explore Demo — CareerOS';
  }, []);

  const handleSelectDemo = (demoId: string) => {
    const selected = selectDemoProfileSession(demoId);
    if (selected) {
      navigate('/dashboard');
    }
  };

  return (
    <motion.section
      className="demo-shell"
      aria-labelledby="demo-heading"
      initial={prefersReducedMotion ? false : { opacity: 0.94, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: CINEMATIC_EASE }}
    >
      <header className="demo-header">
        <p className="onboarding-eyebrow">Demo Mode</p>
        <h1
          id="demo-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          Choose a student profile to preview CareerOS.
        </h1>
        <p className="q-subtitle">
          Select a realistic sample profile to preview the workspace without affecting any
          of your personal answers.
        </p>
      </header>

      <div className="demo-list">
        {DEMO_PROFILES.map((entry) => {
          const { profile } = entry;
          const interests = getAllInterests(profile);

          return (
            <article key={entry.id} className="demo-item">
              <div className="demo-item__main">
                <div className="demo-item__heading-row">
                  <h2 className="demo-item__title">{entry.personaTitle}</h2>
                  <span className="demo-item__stage">
                    {getEducationLabel(profile.educationLevel)} · {profile.academicStage}
                  </span>
                </div>

                <p className="demo-item__tagline">{entry.tagline}</p>

                <dl className="demo-item__specs">
                  <div className="demo-item__spec">
                    <dt>Discipline</dt>
                    <dd>{formatDisciplineSummary(profile)}</dd>
                  </div>
                  <div className="demo-item__spec">
                    <dt>Direction</dt>
                    <dd>{formatAspirationSummary(profile)}</dd>
                  </div>
                  <div className="demo-item__spec">
                    <dt>Interests</dt>
                    <dd>{interests.slice(0, 3).join(', ')}</dd>
                  </div>
                  <div className="demo-item__spec">
                    <dt>Pace</dt>
                    <dd>{getLearningTimeLabel(profile.learningTime)}</dd>
                  </div>
                </dl>
              </div>

              <div className="demo-item__action">
                <button
                  type="button"
                  className="cta-button cta-button--secondary demo-item__button"
                  onClick={() => handleSelectDemo(entry.id)}
                >
                  <span>Load {entry.personaTitle}</span>
                  <span className="cta-button__arrow">
                    <ArrowRightIcon />
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="demo-footer">
        <Link to="/" className="nav-ghost-button">
          Back to Home
        </Link>
        <Link to="/onboarding" className="cta-button cta-button--primary">
          <span>Begin Personal Onboarding</span>
          <span className="cta-button__arrow">
            <ArrowRightIcon />
          </span>
        </Link>
      </div>
    </motion.section>
  );
}
