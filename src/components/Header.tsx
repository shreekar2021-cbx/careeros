import { useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { subscribeActiveRegisteredUser } from '../storage/accountScope';
import {
  loadActiveDashboardSession,
  subscribeProfileSession,
} from '../storage/profileStorage';
import { BrandMark } from './BrandMark';

const WORKSPACE_ROUTES = new Set([
  '/dashboard',
  '/roadmap',
  '/learn',
  '/jobs',
  '/profile',
]);

function subscribeWorkspaceAvailability(onChange: () => void): () => void {
  const unsubscribeProfile = subscribeProfileSession(onChange);
  const unsubscribeAccount = subscribeActiveRegisteredUser(onChange);
  return () => {
    unsubscribeProfile();
    unsubscribeAccount();
  };
}

function hasWorkspaceProfile(): boolean {
  return Boolean(loadActiveDashboardSession().profile);
}

export function Header() {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';
  const isWorkspace = WORKSPACE_ROUTES.has(pathname);
  const { user, signOutAccount } = useAuth();

  const hasActiveSession = useSyncExternalStore(
    subscribeWorkspaceAvailability,
    hasWorkspaceProfile,
  );

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to="/" className="brand-link" aria-label="CareerOS Home">
          <BrandMark />
          <span>CareerOS</span>
        </Link>

        {!isLanding && (
          <nav className="site-nav" aria-label="Primary navigation">
            <Link to="/" className="site-nav__link">
              Home
            </Link>
            {!isWorkspace && pathname !== '/onboarding' && (
              <Link to="/onboarding" className="site-nav__link">
                Guest Assessment
              </Link>
            )}
            {pathname !== '/demo' && (
              <Link to="/demo" className="site-nav__link">
                Demo
              </Link>
            )}
            {hasActiveSession && !isWorkspace && (
              <Link to="/dashboard" className="site-nav__link">
                Workspace
              </Link>
            )}
            {user ? (
              <button
                type="button"
                className="site-nav__button"
                onClick={() => void signOutAccount()}
              >
                Sign out
              </button>
            ) : (
              pathname !== '/auth' && (
                <Link to="/auth" className="site-nav__link">
                  Sign in
                </Link>
              )
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
