import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import type { ActiveDashboardSession } from '../../storage/profileStorage';
import type { CareerIntelligencePlan } from '../../types/careerIntelligence';

interface WorkspaceShellProps {
  session: ActiveDashboardSession;
  plan: CareerIntelligencePlan | null;
  loading: boolean;
  fallbackNotice: string | null;
  onRegenerate: () => void;
  onSwitchToPersonal: () => void;
  children: ReactNode;
}

const WORKSPACE_TABS = [
  { to: '/dashboard', label: 'Overview' },
  { to: '/roadmap', label: 'Career Roadmap' },
  { to: '/learn', label: 'Learning Resources' },
  { to: '/jobs', label: 'Internships & Jobs' },
  { to: '/profile', label: 'My Profile' },
] as const;

function formatPlanSourceLabel(plan: CareerIntelligencePlan | null): string | null {
  if (!plan) return null;
  if (plan.source === 'sample-fallback') return 'Sample Offline Plan';
  const modelSuffix = plan.modelUsed ? ` · ${plan.modelUsed}` : '';
  if (plan.source === 'groq') return `Groq${modelSuffix}`;
  if (plan.source === 'gemini') return `Gemini${modelSuffix}`;
  return null;
}

function formatWorkspaceModeLabel(
  session: ActiveDashboardSession,
  userName: string | undefined,
): string {
  if (session.mode === 'demo') {
    return `Demo · ${session.demoPersonaTitle ?? 'Student Preview'}`;
  }
  if (session.accessMode === 'registered') {
    return userName?.trim() ? `Registered · ${userName}` : 'Registered';
  }
  return 'Guest Mode · Local Progress';
}

interface WorkspaceContextActionsProps {
  hasProfile: boolean;
  hasPersonalProfile: boolean;
  isDemo: boolean;
  hasUser: boolean;
  loading: boolean;
  onRegenerate: () => void;
  onSwitchToPersonal: () => void;
  onSignOut: () => void;
}

function WorkspaceContextActions({
  hasProfile,
  hasPersonalProfile,
  isDemo,
  hasUser,
  loading,
  onRegenerate,
  onSwitchToPersonal,
  onSignOut,
}: WorkspaceContextActionsProps) {
  return (
    <div className="ws-context-actions">
      {hasProfile && (
        <button
          type="button"
          className="ws-text-action"
          onClick={onRegenerate}
          disabled={loading}
        >
          {loading ? 'Analyzing…' : 'Regenerate'}
        </button>
      )}
      {!isDemo && !hasUser && (
        <Link to="/auth?mode=register" className="ws-text-action ws-text-action--accent">
          Save to account
        </Link>
      )}
      {!isDemo && hasUser && (
        <button type="button" className="ws-text-action" onClick={onSignOut}>
          Sign out
        </button>
      )}
      {isDemo && (
        <>
          <Link to="/demo" className="ws-text-action">
            Switch demo
          </Link>
          {hasPersonalProfile ? (
            <button
              type="button"
              className="ws-text-action"
              onClick={onSwitchToPersonal}
            >
              {hasUser ? 'Return to account' : 'Use guest profile'}
            </button>
          ) : (
            <Link to="/onboarding" className="ws-text-action ws-text-action--accent">
              Start guest assessment
            </Link>
          )}
        </>
      )}
    </div>
  );
}

export function WorkspaceShell({
  session,
  plan,
  loading,
  fallbackNotice,
  onRegenerate,
  onSwitchToPersonal,
  children,
}: WorkspaceShellProps) {
  const { user, signOutAccount } = useAuth();
  const isDemo = session.mode === 'demo';
  const sourceLabel = formatPlanSourceLabel(plan);
  const modeLabel = formatWorkspaceModeLabel(session, user?.name);

  return (
    <div className="ws-shell">
      <div className="ws-topbar">
        <div className="ws-context">
          <span className="ws-context__mode">{modeLabel}</span>
          {sourceLabel && (
            <span
              className={`ws-context__source${
                plan?.source === 'sample-fallback'
                  ? ' ws-context__source--sample'
                  : ''
              }`}
            >
              {sourceLabel}
            </span>
          )}
        </div>

        <WorkspaceContextActions
          hasProfile={Boolean(session.profile)}
          hasPersonalProfile={session.hasPersonalProfile}
          isDemo={isDemo}
          hasUser={Boolean(user)}
          loading={loading}
          onRegenerate={onRegenerate}
          onSwitchToPersonal={onSwitchToPersonal}
          onSignOut={() => void signOutAccount()}
        />
      </div>

      <nav className="ws-nav" aria-label="CareerOS Workspace">
        {WORKSPACE_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `ws-nav__link${isActive ? ' ws-nav__link--active' : ''}`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      {fallbackNotice && (
        <div className="ws-notice" role="status">
          <span>{fallbackNotice}</span>
          {!isDemo && (
            <button
              type="button"
              className="ws-notice__retry"
              onClick={onRegenerate}
              disabled={loading}
            >
              Retry Live AI
            </button>
          )}
        </div>
      )}

      <div className="ws-content">{children}</div>
    </div>
  );
}
