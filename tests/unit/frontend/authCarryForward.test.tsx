// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../../src/context/AuthContext';
import { clearAccountStores } from '../../../src/services/accountSync';
import { setActiveRegisteredUser } from '../../../src/storage/accountScope';
import { saveCompletedPersonalProfile } from '../../../src/storage/profileStorage';
import { personalProfile } from './fixtures';

const signUpEmailMock = vi.hoisted(() => vi.fn());

vi.mock('../../../src/lib/authClient', () => ({
  authClient: {
    signUp: { email: signUpEmailMock },
    signIn: { email: vi.fn() },
    signOut: vi.fn(async () => {}),
  },
}));

beforeEach(() => {
  localStorage.clear();
  setActiveRegisteredUser(null);
  clearAccountStores('usr-new');
  signUpEmailMock.mockReset();
});

afterEach(() => {
  cleanup();
  setActiveRegisteredUser(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function AuthWrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

test('carries forward the completed guest profile during signUpWithEmail before returning hasSavedProfile', async () => {
  const guestProfile = personalProfile();
  saveCompletedPersonalProfile(guestProfile);

  const user = { id: 'usr-new', name: 'Aarav', email: 'aarav@example.test' };
  let migratedProfile: unknown = null;

  signUpEmailMock.mockResolvedValue({ data: { user }, error: null });

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
      const body = JSON.parse(String(init.body ?? '{}')) as { profile?: unknown };
      migratedProfile = body.profile ?? null;
      return Response.json({ ok: true });
    }
    if (url.startsWith('/api/account/state')) {
      if (migratedProfile === null && signUpEmailMock.mock.calls.length === 0) {
        return new Response(null, { status: 401 });
      }
      return Response.json({
        user,
        state: {
          profile: migratedProfile,
          activeCareerId: null,
          plans: [],
          progressByCareerId: {},
          readinessByCareerId: {},
          updatedAt: migratedProfile ? guestProfile.updatedAt : null,
        },
      });
    }
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);

  const { result } = renderHook(() => useAuth(), { wrapper: AuthWrapper });

  await waitFor(() => expect(result.current.authChecked).toBe(true));

  let signUpResult: Awaited<ReturnType<typeof result.current.signUpWithEmail>> | undefined;
  await act(async () => {
    signUpResult = await result.current.signUpWithEmail({
      name: user.name,
      email: user.email,
      password: 'Password123!',
      carryForwardGuest: true,
    });
  });

  expect(signUpResult).toEqual({ ok: true, hasSavedProfile: true });
  expect(migratedProfile).toMatchObject({ id: guestProfile.id, completed: true });
});
