import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRightIcon } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { loadGuestCompletedProfile } from '../storage/profileStorage';

type AuthFormMode = 'sign-in' | 'register';

const MIN_NAME_LENGTH = 2;
const MIN_PASSWORD_LENGTH = 8;

function validateAuthCredentials(
  mode: AuthFormMode,
  name: string,
  email: string,
  password: string,
): string | null {
  if (mode === 'register' && name.trim().length < MIN_NAME_LENGTH) {
    return 'Enter your name so CareerOS can personalize your account workspace.';
  }
  if (!email.trim() || !email.includes('@')) {
    return 'Enter a valid email address.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  return null;
}

function getSubmitButtonLabel(mode: AuthFormMode, submitting: boolean): string {
  if (mode === 'register') {
    return submitting ? 'Creating account…' : 'Create Account';
  }
  return submitting ? 'Signing in…' : 'Sign In';
}

interface SignedInAccountViewProps {
  user: { name: string; email: string };
  onSignOut: () => void;
}

function SignedInAccountView({ user, onSignOut }: SignedInAccountViewProps) {
  return (
    <section className="auth-shell" aria-labelledby="auth-heading">
      <header className="auth-header">
        <p className="onboarding-eyebrow">Registered Mode</p>
        <h1
          id="auth-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          Signed in as {user.name}.
        </h1>
        <p className="q-subtitle">
          {user.email} — Your profile, career roadmap, learning status, and readiness
          assessments sync to your account database automatically.
        </p>
      </header>

      <div className="auth-card">
        <div className="auth-actions">
          <Link to="/dashboard" className="cta-button cta-button--primary">
            <span>Open Workspace</span>
            <span className="cta-button__arrow">
              <ArrowRightIcon />
            </span>
          </Link>
          <Link to="/onboarding" className="cta-button cta-button--secondary">
            <span>Update Onboarding</span>
          </Link>
          <button
            type="button"
            className="nav-ghost-button"
            onClick={onSignOut}
          >
            Sign out
          </button>
        </div>
      </div>
    </section>
  );
}

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    user,
    authChecked,
    authConfigured,
    signInWithEmail,
    signUpWithEmail,
    signOutAccount,
  } = useAuth();

  const initialTab: AuthFormMode =
    searchParams.get('mode') === 'register' ? 'register' : 'sign-in';

  const [mode, setMode] = useState<AuthFormMode>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [carryForwardGuest, setCarryForwardGuest] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasGuestProfile] = useState(() => Boolean(loadGuestCompletedProfile()));

  useEffect(() => {
    document.title = user
      ? 'Account — CareerOS'
      : mode === 'register'
        ? 'Create Account — CareerOS'
        : 'Sign In — CareerOS';
  }, [mode, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validateAuthCredentials(mode, name, email, password);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await signUpWithEmail({
              name,
              email,
              password,
              carryForwardGuest: carryForwardGuest && hasGuestProfile,
            })
          : await signInWithEmail(email, password);

      if (!result.ok) {
        setError(result.error || 'Authentication could not be completed.');
        return;
      }

      navigate(result.hasSavedProfile ? '/dashboard' : '/onboarding');
    } finally {
      setSubmitting(false);
    }
  };

  if (authChecked && user) {
    return (
      <SignedInAccountView
        user={user}
        onSignOut={() => void signOutAccount()}
      />
    );
  }

  return (
    <section className="auth-shell" aria-labelledby="auth-heading">
      <header className="auth-header">
        <p className="onboarding-eyebrow">Registered Mode</p>
        <h1
          id="auth-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          {mode === 'sign-in'
            ? 'Sign in to restore your saved plan.'
            : 'Create a persistent CareerOS account.'}
        </h1>
        <p className="q-subtitle">
          Save your student profile, roadmap progress, and career readiness evaluations
          across sessions. Or continue immediately as a guest or demo user without an
          account.
        </p>
      </header>

      {authChecked && !authConfigured && (
        <div className="ws-notice auth-config-notice" role="status">
          <div>
            <strong>Registered accounts require server configuration.</strong> Set{' '}
            <code>DATABASE_URL</code> (Neon Postgres) and{' '}
            <code>BETTER_AUTH_SECRET</code> to enable sign-in and account persistence.
            Guest Mode and Demo Mode remain fully usable right now.
          </div>
        </div>
      )}

      <div className="auth-card">
        <div className="auth-tabs" role="tablist" aria-label="Account mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sign-in'}
            className={`auth-tab${mode === 'sign-in' ? ' auth-tab--active' : ''}`}
            onClick={() => {
              setMode('sign-in');
              setError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab${mode === 'register' ? ' auth-tab--active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <div className="auth-field">
              <label htmlFor="auth-name" className="auth-label">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                className="q-input"
                placeholder="e.g. Aarav Mehta"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email" className="auth-label">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              className="q-input"
              placeholder="you@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password" className="auth-label">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="q-input"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </div>

          {mode === 'register' && hasGuestProfile && (
            <label className="auth-checkbox">
              <input
                type="checkbox"
                checked={carryForwardGuest}
                onChange={(e) => setCarryForwardGuest(e.target.checked)}
                disabled={submitting}
              />
              <span>
                Carry forward my current guest profile and progress into this account
              </span>
            </label>
          )}

          {error && (
            <p className="q-error" role="alert">
              {error}
            </p>
          )}

          <div className="auth-actions">
            <button
              type="submit"
              className="cta-button cta-button--primary"
              disabled={submitting}
            >
              <span>{getSubmitButtonLabel(mode, submitting)}</span>
              <span className="cta-button__arrow">
                <ArrowRightIcon />
              </span>
            </button>

            <Link to="/onboarding" className="cta-button cta-button--secondary">
              <span>Continue as Guest</span>
            </Link>
          </div>
        </form>
      </div>

      <footer className="auth-footer">
        <Link to="/" className="nav-ghost-button">
          ← Back to home
        </Link>
        <Link to="/demo" className="ws-text-action">
          Or explore offline demo profiles →
        </Link>
      </footer>
    </section>
  );
}
