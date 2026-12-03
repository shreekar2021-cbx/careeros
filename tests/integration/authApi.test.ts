import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BetterAuthOptions } from 'better-auth';

const { schemaRunner, pool } = vi.hoisted(() => ({
  schemaRunner: vi.fn(),
  pool: {},
}));

vi.mock('better-auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('better-auth')>();
  const { memoryAdapter } = await import('better-auth/adapters/memory');
  return {
    ...real,
    betterAuth: (options: BetterAuthOptions) => real.betterAuth({
      ...options,
      database: memoryAdapter({ user: [], session: [], account: [], verification: [], rateLimit: [] }),
      rateLimit: { enabled: false },
    }),
  };
});

vi.mock('better-auth/db/migration', () => ({
  getMigrations: async () => ({ runMigrations: schemaRunner }),
}));

vi.mock('../../server/db.js', () => ({
  getDbPool: () => pool,
  ensureCareerOsTables: async () => {},
}));

vi.mock('../../server/rateLimiter.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../server/rateLimiter.js')>(),
  consumeRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}));

function unexpectedGeminiClient() {
  throw new Error('Unexpected Gemini client in auth integration tests.');
}

vi.mock('@google/genai', () => ({ GoogleGenAI: unexpectedGeminiClient }));

const origin = 'https://careeros.test';
const account = {
  name: 'CareerOS Test Student',
  email: 'auth-student@example.test',
  password: 'fixture-password-for-auth-test',
};

function request(path: string, options: RequestInit = {}): Request {
  return new Request(origin + path, options);
}

function emailRequest(path: string, payload: unknown, requestOrigin = origin): Request {
  return request(path, {
    method: 'POST',
    headers: { Origin: requestOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

function extractSessionCookie(response: Response): string {
  const cookie = response.headers.getSetCookie().find((entry) => entry.includes('session_token='));
  expect(cookie).toBeDefined();
  expect(cookie).toContain('Secure');
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=Lax');
  return cookie!.split(';')[0];
}

beforeAll(async () => {
  // Initialize the shared SDK fixture once. Each case still reloads the route and auth instance.
  await import('better-auth');
});

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('VERCEL_URL', '');
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
  vi.stubEnv('BETTER_AUTH_URL', origin);
  vi.stubEnv('BETTER_AUTH_SECRET', 'fixture-signing-material-for-auth-tests-only-2026');
  vi.stubEnv('AUTH_SECRET', '');
  vi.stubEnv('DATABASE_URL', 'postgres://fixture-db.invalid/careeros');
  vi.stubEnv('POSTGRES_URL', '');
  schemaRunner.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Vercel auth handlers with the Better Auth memory adapter', () => {
  it('registers, signs in fresh, resolves the cookie, and invalidates it when signing out', async () => {
    const signUp = (await import('../../api/auth/sign-up/email.js')).POST;
    const signIn = (await import('../../api/auth/sign-in/email.js')).POST;
    const sessionRoute = await import('../../api/auth/[...all].js');
    const signUpResponse = await signUp(emailRequest('/api/auth/sign-up/email', account));
    expect(signUpResponse.status).toBe(200);
    expect(signUpResponse.headers.get('Cache-Control')).toBe('no-store');
    expect(signUpResponse.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(extractSessionCookie(signUpResponse)).toMatch(/session_token=/);

    const signInResponse = await signIn(emailRequest('/api/auth/sign-in/email', {
      email: account.email,
      password: account.password,
    }));
    expect(signInResponse.status).toBe(200);
    const cookie = extractSessionCookie(signInResponse);
    const getSession = () => sessionRoute.GET(request('/api/auth/get-session', {
      headers: { Cookie: cookie },
    }));

    const signedIn = await getSession();
    expect(signedIn.status).toBe(200);
    expect(await signedIn.json()).toMatchObject({
      user: { email: account.email, name: account.name },
    });
    const { getAuthenticatedUserFromHeaders } = await import('../../server/auth.js');
    expect(await getAuthenticatedUserFromHeaders(new Headers({ Cookie: cookie })))
      .toMatchObject({ id: expect.any(String), email: account.email, name: account.name });

    const signOut = await sessionRoute.POST(request('/api/auth/sign-out', {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin },
    }));
    expect(signOut.status).toBe(200);
    expect(await (await getSession()).json()).toBeNull();
    expect(await getAuthenticatedUserFromHeaders(new Headers({ Cookie: cookie }))).toBeNull();
    expect(schemaRunner).not.toHaveBeenCalled();
  });

  it('returns an empty session for a request without a cookie', async () => {
    const { GET } = await import('../../api/auth/[...all].js');
    const response = await GET(request('/api/auth/get-session'));
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  });

  it('rejects a sign-in with an incorrect password', async () => {
    const signUp = (await import('../../api/auth/sign-up/email.js')).POST;
    const signIn = (await import('../../api/auth/sign-in/email.js')).POST;
    expect((await signUp(emailRequest('/api/auth/sign-up/email', account))).status).toBe(200);
    const response = await signIn(emailRequest('/api/auth/sign-in/email', {
      email: account.email,
      password: 'fixture-incorrect-password',
    }));
    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('rejects sign-up from an origin outside the configured allowlist', async () => {
    const { POST } = await import('../../api/auth/sign-up/email.js');
    const response = await POST(emailRequest('/api/auth/sign-up/email', account, 'https://other.test'));
    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('rejects an oversized sign-up body before passing it to Better Auth', async () => {
    const { POST } = await import('../../api/auth/sign-up/email.js');
    const response = await POST(emailRequest('/api/auth/sign-up/email', {
      ...account, name: 'a'.repeat(17_000),
    }));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('degrades gracefully when account services are not configured', async () => {
    vi.stubEnv('DATABASE_URL', '');
    const { GET } = await import('../../api/auth/[...all].js');
    const response = await GET(request('/api/auth/get-session'));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
  });

  it('retries an interrupted standalone schema initialization and hides diagnostic details', async () => {
    vi.stubEnv('VERCEL', '');
    const secretDiagnostic = 'fixture internal migration detail';
    schemaRunner.mockRejectedValueOnce(new Error(secretDiagnostic)).mockResolvedValueOnce(undefined);
    const { GET } = await import('../../api/auth/[...all].js');
    const failed = await GET(request('/api/auth/get-session'));
    expect(failed.status).toBe(500);
    const errorBody = await failed.text();
    expect(JSON.parse(errorBody)).toMatchObject({ code: 'AUTH_SERVICE_ERROR' });
    expect(errorBody).not.toContain(secretDiagnostic);
    expect(vi.mocked(console.error).mock.calls.flat()).not.toContain(secretDiagnostic);
    const retry = await GET(request('/api/auth/get-session'));
    expect(retry.status).toBe(200);
    expect(await retry.json()).toBeNull();
    expect(schemaRunner).toHaveBeenCalledTimes(2);
  });

  it('routes PUT, PATCH, DELETE, and OPTIONS requests on the catch-all auth handler with security headers', async () => {
    const { PUT, PATCH, DELETE, OPTIONS } = await import('../../api/auth/[...all].js');
    for (const handler of [PUT, PATCH, DELETE, OPTIONS]) {
      const response = await handler(request('/api/auth/get-session', {
        method: 'GET',
        headers: { Origin: origin },
      }));
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    }
  });
});
