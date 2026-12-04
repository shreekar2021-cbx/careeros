// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../../src/context/AuthContext';
import {
  buildGuestMigrationPatch,
  clearAccountStores,
  fetchAuthenticatedAccountState,
  fetchRuntimeCapabilities,
  hydrateAccountStores,
  syncRegisteredAccountPatch,
} from '../../../src/services/accountSync';
import { getActiveRegisteredUser, setActiveRegisteredUser } from '../../../src/storage/accountScope';
import {
  loadActiveDashboardSession,
  saveCompletedPersonalProfile,
  selectDemoProfileSession,
} from '../../../src/storage/profileStorage';
import { personalProfile, planFor } from './fixtures';

const authApiMocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../../../src/lib/authClient', () => ({
  authClient: {
    signIn: { email: authApiMocks.signInEmail },
    signUp: { email: authApiMocks.signUpEmail },
    signOut: authApiMocks.signOut,
  },
}));

function Wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

const alice = { id: 'ctx-alice', name: 'Alice', email: 'alice@example.test' };

beforeEach(() => {
  localStorage.clear();
  setActiveRegisteredUser(null);
  clearAccountStores(alice.id);
  authApiMocks.signInEmail.mockReset();
  authApiMocks.signUpEmail.mockReset();
  authApiMocks.signOut.mockReset().mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('useAuth throws clearly when called outside AuthProvider', () => {
  expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside AuthProvider.');
});

test('clears stale local account stores when runtime health reports auth unconfigured', async () => {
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

  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        ok: true,
        aiConfigured: true,
        provider: 'groq',
        model: 'openai/gpt-oss-120b',
        fallbackAvailable: false,
        authConfigured: false,
        databaseConfigured: false,
      }),
    ),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  expect(result.current.authConfigured).toBe(false);
  expect(result.current.user).toBeNull();
  expect(getActiveRegisteredUser()).toBeNull();
});

test('preserves active Demo mode during cookie session hydration', async () => {
  selectDemoProfileSession('demo-engineering');
  const profile = personalProfile();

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
          authConfigured: true,
          databaseConfigured: true,
        });
      }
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
    }),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  expect(result.current.user).toEqual(alice);
  expect(loadActiveDashboardSession().mode).toBe('demo');
});

test('handles signInWithEmail error states, missing account payload, exceptions, and signOut failures', async () => {
  const profile = personalProfile();
  let returnStateOnAccountGet = false;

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
          authConfigured: true,
          databaseConfigured: true,
        });
      }
      if (!returnStateOnAccountGet) {
        return new Response(null, { status: 401 });
      }
      return Response.json({
        user: alice,
        state: {
          profile,
          activeCareerId: null,
          plans: [planFor(profile)],
          progressByCareerId: {},
          readinessByCareerId: {},
          updatedAt: profile.updatedAt,
        },
      });
    }),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  authApiMocks.signInEmail.mockResolvedValueOnce({
    data: null,
    error: { message: 'Invalid credentials' },
  });
  let outcome: Awaited<ReturnType<typeof result.current.signInWithEmail>> | undefined;
  await act(async () => {
    outcome = await result.current.signInWithEmail('alice@example.test', 'wrongpass123');
  });
  expect(outcome).toEqual({ ok: false, error: 'Invalid credentials' });

  authApiMocks.signInEmail.mockResolvedValueOnce({ data: { user: alice }, error: null });
  await act(async () => {
    outcome = await result.current.signInWithEmail('alice@example.test', 'password123');
  });
  expect(outcome).toMatchObject({ ok: false });

  authApiMocks.signInEmail.mockRejectedValueOnce(new Error('Connection lost'));
  await act(async () => {
    outcome = await result.current.signInWithEmail('alice@example.test', 'password123');
  });
  expect(outcome).toEqual({ ok: false, error: 'Connection lost' });

  returnStateOnAccountGet = true;
  authApiMocks.signInEmail.mockResolvedValueOnce({ data: { user: alice }, error: null });
  await act(async () => {
    outcome = await result.current.signInWithEmail('alice@example.test', 'password123');
  });
  expect(outcome).toEqual({ ok: true, hasSavedProfile: true });
  expect(result.current.user).toEqual(alice);

  authApiMocks.signOut.mockRejectedValueOnce(new Error('Network down during signout'));
  await act(async () => {
    await result.current.signOutAccount();
  });
  expect(result.current.user).toBeNull();
  expect(getActiveRegisteredUser()).toBeNull();
});

test('handles unconfigured auth checks and network/malformed accountSync boundaries', async () => {
  expect(buildGuestMigrationPatch()).toBeNull();

  const profile = personalProfile();
  saveCompletedPersonalProfile(profile);
  expect(buildGuestMigrationPatch()).toMatchObject({
    profile: { id: profile.id },
    activeCareerId: null,
  });

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ invalid: true })),
  );
  expect(await fetchRuntimeCapabilities()).toBeNull();
  expect(await fetchAuthenticatedAccountState()).toBeNull();

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('Offline');
    }),
  );
  expect(await fetchRuntimeCapabilities()).toBeNull();
  expect(await fetchAuthenticatedAccountState()).toBeNull();

  setActiveRegisteredUser(alice);
  expect(await syncRegisteredAccountPatch({ activeCareerId: 'data-analyst' })).toBe(false);

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 500 })),
  );
  expect(await syncRegisteredAccountPatch({ activeCareerId: 'data-analyst' })).toBe(false);

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  expect(await fetchAuthenticatedAccountState()).toBeNull();
});

test('discards stale signUpWithEmail responses and reports signUp failures cleanly', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: false,
          databaseConfigured: false,
        });
      }
      return new Response(null, { status: 401 });
    }),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  const disabledSignIn = await act(async () => result.current.signInWithEmail('a@b.c', '12345678'));
  expect(disabledSignIn).toMatchObject({ ok: false });

  const disabledSignUp = await act(async () =>
    result.current.signUpWithEmail({ name: 'Alice', email: 'a@b.c', password: 'password123' }),
  );
  expect(disabledSignUp).toMatchObject({ ok: false });

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: true,
          databaseConfigured: true,
        });
      }
      return new Response(null, { status: 401 });
    }),
  );
  await act(async () => {
    await result.current.refreshAccountSession();
  });

  authApiMocks.signUpEmail.mockResolvedValueOnce({
    data: null,
    error: { message: 'Email already registered' },
  });
  const errRes = await act(async () =>
    result.current.signUpWithEmail({ name: 'Alice', email: 'a@b.c', password: 'password123' }),
  );
  expect(errRes).toEqual({ ok: false, error: 'Email already registered' });

  authApiMocks.signUpEmail.mockRejectedValueOnce('unexpected');
  const netErr = await act(async () =>
    result.current.signUpWithEmail({ name: 'Alice', email: 'a@b.c', password: 'password123' }),
  );
  expect(netErr).toEqual({ ok: false, error: 'Network error while creating your account.' });
});

test('ignores concurrent signUp completion after signOut without issuing guest migration PUT', async () => {
  const guestProfile = personalProfile();
  saveCompletedPersonalProfile(guestProfile);
  let resolveAccountState!: (res: Response) => void;
  let putCalls = 0;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: true,
          databaseConfigured: true,
        });
      }
      if (url.startsWith('/api/account/state') && init?.method === 'PUT') {
        putCalls += 1;
        return new Response(null, { status: 409 });
      }
      if (url.startsWith('/api/account/state')) {
        if (authApiMocks.signUpEmail.mock.calls.length === 0) {
          return new Response(null, { status: 401 });
        }
        return new Promise<Response>((resolve) => {
          resolveAccountState = resolve;
        });
      }
      return new Response(null, { status: 404 });
    }),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  authApiMocks.signUpEmail.mockResolvedValueOnce({ data: { user: alice }, error: null });
  const signUpPromise = result.current.signUpWithEmail({
    name: alice.name,
    email: alice.email,
    password: 'password123',
    carryForwardGuest: true,
  });

  await waitFor(() => expect(resolveAccountState).toBeTypeOf('function'));
  await act(async () => {
    await result.current.signOutAccount();
  });

  resolveAccountState(
    Response.json({
      user: alice,
      state: {
        profile: null,
        activeCareerId: null,
        plans: [],
        progressByCareerId: {},
        readinessByCareerId: {},
        updatedAt: null,
      },
    }),
  );

  const outcome = await signUpPromise;
  expect(outcome).toEqual({ ok: false });
  expect(result.current.user).toBeNull();
  expect(getActiveRegisteredUser()).toBeNull();
  expect(putCalls).toBe(0);
});

test('hydrates directly from migration PUT payload and rejects cross-tab session owner conflict', async () => {
  const guestProfile = personalProfile();
  saveCompletedPersonalProfile(guestProfile);
  let getCountAfterSignUp = 0;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/health')) {
        return Response.json({
          ok: true,
          aiConfigured: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          fallbackAvailable: false,
          authConfigured: true,
          databaseConfigured: true,
        });
      }
      if (url.startsWith('/api/account/state') && init?.method === 'PUT') {
        const parsed = JSON.parse(String(init.body ?? '{}')) as { expectedUserId?: string };
        if (parsed.expectedUserId === alice.id) {
          return Response.json({
            user: alice,
            state: {
              profile: guestProfile,
              activeCareerId: null,
              plans: [],
              progressByCareerId: {},
              readinessByCareerId: {},
              updatedAt: guestProfile.updatedAt,
            },
          });
        }
        return Response.json({ error: 'Mismatch', code: 'ACCOUNT_SESSION_MISMATCH' }, { status: 409 });
      }
      if (url.startsWith('/api/account/state')) {
        if (authApiMocks.signUpEmail.mock.calls.length === 0) {
          return new Response(null, { status: 401 });
        }
        getCountAfterSignUp += 1;
        if (getCountAfterSignUp === 1) {
          return Response.json({
            user: alice,
            state: {
              profile: null,
              activeCareerId: null,
              plans: [],
              progressByCareerId: {},
              readinessByCareerId: {},
              updatedAt: null,
            },
          });
        }
        return new Response(null, { status: 503 });
      }
      return new Response(null, { status: 404 });
    }),
  );

  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.authChecked).toBe(true));

  authApiMocks.signUpEmail.mockResolvedValueOnce({ data: { user: alice }, error: null });
  let res: Awaited<ReturnType<typeof result.current.signUpWithEmail>> | undefined;
  await act(async () => {
    res = await result.current.signUpWithEmail({
      name: alice.name,
      email: alice.email,
      password: 'password123',
      carryForwardGuest: true,
    });
  });
  expect(res).toEqual({ ok: true, hasSavedProfile: true });
  expect(getCountAfterSignUp).toBe(1);

  const bob = { id: 'ctx-bob', name: 'Bob', email: 'bob@example.test' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/account/state') && init?.method === 'PUT') {
        return Response.json({ error: 'Mismatch', code: 'ACCOUNT_SESSION_MISMATCH' }, { status: 409 });
      }
      if (url.startsWith('/api/account/state')) {
        return Response.json({
          user: bob,
          state: {
            profile: null,
            activeCareerId: null,
            plans: [],
            progressByCareerId: {},
            readinessByCareerId: {},
            updatedAt: null,
          },
        });
      }
      return new Response(null, { status: 404 });
    }),
  );
  authApiMocks.signUpEmail.mockResolvedValueOnce({ data: { user: bob }, error: null });
  await act(async () => {
    res = await result.current.signUpWithEmail({
      name: bob.name,
      email: bob.email,
      password: 'password123',
      carryForwardGuest: true,
    });
  });
  expect(res?.ok).toBe(false);
  expect(res?.error).toContain('session changed');
});
