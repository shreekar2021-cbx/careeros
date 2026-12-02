import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRightIcon } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { loadActiveDashboardSession } from '../storage/profileStorage';

const CINEMATIC_EASE = [0.22, 1, 0.36, 1] as const;

export function LandingPage() {
  const prefersReducedMotion = useReducedMotion();
  const { user, signOutAccount } = useAuth();
  const hasRegisteredProfile =
    Boolean(user) && Boolean(loadActiveDashboardSession().hasPersonalProfile);

  useEffect(() => {
    document.title = 'CareerOS — Your future. Reimagined.';
  }, []);

  return (
    <section className="hero" aria-labelledby="hero-heading">
      <motion.h1
        id="hero-heading"
        data-route-heading="true"
        tabIndex={-1}
        className="hero__headline"
        initial={prefersReducedMotion ? false : { opacity: 0.08, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: CINEMATIC_EASE }}
      >
        <span className="hero__phrase">Your future.</span>{' '}
        <span className="hero__phrase">Reimagined.</span>
      </motion.h1>

      <motion.p
        className="hero__subtitle"
        initial={prefersReducedMotion ? false : { opacity: 0.08, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.08, ease: CINEMATIC_EASE }}
      >
        <span className="hero__phrase">Discover your potential.</span>{' '}
        <span className="hero__phrase">Find your direction.</span>{' '}
        <span className="hero__phrase">Build your future.</span>
      </motion.p>

      {/* Stationary, immediately rendered & accessible CTAs covering all three access modes */}
      <div className="hero__actions">
        {user && hasRegisteredProfile ? (
          <Link to="/dashboard" className="cta-button cta-button--primary">
            <span>Continue Workspace</span>
            <span className="cta-button__arrow">
              <ArrowRightIcon />
            </span>
          </Link>
        ) : (
          <Link to="/onboarding" className="cta-button cta-button--primary">
            <span>Begin Your Journey</span>
            <span className="cta-button__arrow">
              <ArrowRightIcon />
            </span>
          </Link>
        )}

        <Link to="/demo" className="cta-button cta-button--secondary">
          <span>Explore Demo</span>
        </Link>

        {user ? (
          <Link to="/auth" className="cta-button cta-button--secondary">
            <span>Account · {user.name.split(' ')[0]}</span>
          </Link>
        ) : (
          <Link to="/auth" className="cta-button cta-button--secondary">
            <span>Sign in / Register</span>
          </Link>
        )}
      </div>

      <nav className="hero__modes" aria-label="Access modes">
        <Link to="/onboarding" className="hero__mode-link">
          <span className="hero__mode-title">Guest</span>
          <span className="hero__mode-desc">Live AI assessment · Local persistence</span>
        </Link>
        <span className="hero__mode-sep" aria-hidden="true" />
        <Link to="/demo" className="hero__mode-link">
          <span className="hero__mode-title">Demo</span>
          <span className="hero__mode-desc">Sample student profiles · Offline ready</span>
        </Link>
        <span className="hero__mode-sep" aria-hidden="true" />
        {user ? (
          <div className="hero__mode-link hero__mode-link--static">
            <span className="hero__mode-title">Signed in as {user.name}</span>
            <button
              type="button"
              className="hero__mode-signout"
              onClick={() => void signOutAccount()}
            >
              Sign out
            </button>
          </div>
        ) : (
          <Link to="/auth" className="hero__mode-link">
            <span className="hero__mode-title">Registered</span>
            <span className="hero__mode-desc">Account sync · Saved across sessions</span>
          </Link>
        )}
      </nav>
    </section>
  );
}
