// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../../../src/app/App';
import { AppShell } from '../../../src/app/AppShell';
import { AppRoutes } from '../../../src/app/routes';
import { AuthProvider } from '../../../src/context/AuthContext';
import { clearAccountStores, hydrateAccountStores } from '../../../src/services/accountSync';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { selectDemoProfileSession } from '../../../src/storage/profileStorage';
import { personalProfile } from './fixtures';

const authClientMocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  signOut: vi.fn(),
  authConfigured: true,
  mediaMatches: false,
  mediaChangeListeners: [] as Array<(e: MediaQueryListEvent) => void>,
}));

vi.mock('../../../src/lib/authClient', () => ({
  authClient: {
    signIn: { email: authClientMocks.signInEmail },
    signUp: { email: authClientMocks.signUpEmail },
    signOut: authClientMocks.signOut,
  },
}));

vi.mock('../../../src/visual/trajectoryEngine', () => ({
  createTrajectoryEngine: () => ({
    setPaused: vi.fn(),
    setIntensity: vi.fn(),
    setClearingBounds: vi.fn(),
    dispose: vi.fn(),
  }),
}));

const alice = { id: 'pub-alice', name: 'Aarav Mehta', email: 'aarav@example.test' };

function installDomAndFetchStubs(options: { authConfigured?: boolean; signedIn?: boolean } = {}) {
  authClientMocks.authConfigured = options.authConfigured ?? true;
  authClientMocks.mediaChangeListeners = [];

  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('reduced-motion') ? authClientMocks.mediaMatches : false,
      media: query,
      addEventListener: (_event: string, listener: (e: MediaQueryListEvent) => void) => {
        if (query.includes('reduced-motion')) authClientMocks.mediaChangeListeners.push(listener);
      },
      removeEventListener: vi.fn(),
    })),
  );

  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: authClientMocks.authConfigured,
          databaseConfigured: authClientMocks.authConfigured,
        });
      }
      if (url.startsWith('/api/account/state')) {
        if (options.signedIn) {
          const profile = personalProfile();
          return Response.json({
            user: alice,
            state: {
              profile,
              activeCareerId: null,
              plans: [],
              progressByCareerId: {},
              readinessByCareerId: {},
              updatedAt: profile.updatedAt,
            },
          });
        }
        return new Response(null, { status: 401 });
      }
      return new Response(null, { status: 404 });
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('scrollTo', vi.fn());
  HTMLElement.prototype.scrollIntoView = vi.fn();
  setActiveRegisteredUser(null);
  clearAccountStores(alice.id);
  authClientMocks.signInEmail.mockReset();
  authClientMocks.signUpEmail.mockReset();
  authClientMocks.signOut.mockReset().mockResolvedValue({});
  authClientMocks.mediaMatches = false;
  installDomAndFetchStubs();
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('App entrypoint renders NotFoundPage on unknown paths, manages AppShell motion toggle, and updates via media listener', async () => {
  window.history.pushState({}, '', '/nonexistent-route-phase3');
  render(<App />);

  expect(await screen.findByText('Route not found.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Return Home' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeTruthy();

  const pauseButton = screen.getByRole('button', { name: 'Pause background animation' });
  fireEvent.click(pauseButton);
  expect(screen.getByRole('button', { name: 'Resume background animation' })).toBeTruthy();

  act(() => {
    authClientMocks.mediaChangeListeners.forEach((cb) => cb({ matches: true } as MediaQueryListEvent));
  });
  expect(screen.getByRole('button', { name: 'Resume background animation' })).toBeTruthy();
});

test('LandingPage shows guest/demo/auth CTAs when signed out and registered actions when signed in', async () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: /Your future\. Reimagined\./i })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Begin Your Journey' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Explore Demo' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign in / Register' })).toBeTruthy();
  cleanup();

  const profile = personalProfile();
  hydrateAccountStores(alice.id, {
    profile,
    activeCareerId: null,
    plans: [],
    progressByCareerId: {},
    readinessByCareerId: {},
    updatedAt: profile.updatedAt,
  });
  setActiveRegisteredUser(alice);
  installDomAndFetchStubs({ signedIn: true });

  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('link', { name: 'Continue Workspace' })).toBeTruthy();
  expect(screen.getByText(`Signed in as ${alice.name}`)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(authClientMocks.signOut).toHaveBeenCalledTimes(1));
});

test('DemoPage renders all demo personas and navigates to DashboardPage on selection', async () => {
  render(
    <MemoryRouter initialEntries={['/demo']}>
      <AuthProvider>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: /Choose a student profile/i })).toBeTruthy();
  const loadButtons = screen.getAllByRole('button', { name: /^Load / });
  expect(loadButtons).toHaveLength(3);

  fireEvent.click(loadButtons[0]);
  expect(await screen.findByRole('heading', { name: 'Career Overview' })).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy();
});

test('AuthPage validates inputs, handles tabs and authConfigured=false notice, and displays signed-in state', async () => {
  installDomAndFetchStubs({ authConfigured: false, signedIn: false });
  render(
    <MemoryRouter initialEntries={['/auth?mode=register']}>
      <AuthProvider>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText('Registered accounts require server configuration.')).toBeTruthy();

  const submitBtn = screen.getByRole('button', { name: 'Create Account' });
  fireEvent.click(submitBtn);
  expect(screen.getByRole('alert').textContent).toContain('Enter your name');

  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Aarav Mehta' } });
  fireEvent.click(submitBtn);
  expect(screen.getByRole('alert').textContent).toContain('Enter a valid email address.');

  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'aarav@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
  fireEvent.click(submitBtn);
  expect(screen.getByRole('alert').textContent).toContain('Password must be at least 8 characters');

  fireEvent.click(screen.getByRole('tab', { name: 'Sign in' }));
  expect(screen.getByRole('heading', { name: /Sign in to restore your saved plan\./i })).toBeTruthy();
  cleanup();

  selectDemoProfileSession('demo-engineering');
  installDomAndFetchStubs({ authConfigured: true, signedIn: true });
  render(
    <MemoryRouter initialEntries={['/auth']}>
      <AuthProvider>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </AuthProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: `Signed in as ${alice.name}.` })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open Workspace' })).toBeTruthy();
});
