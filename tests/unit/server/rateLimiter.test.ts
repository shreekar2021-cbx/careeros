import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { neon, query, databaseUrl, authSecret } = vi.hoisted(() => ({
  neon: vi.fn(),
  query: vi.fn(),
  databaseUrl: vi.fn(),
  authSecret: vi.fn(),
}));

vi.mock('@neondatabase/serverless', () => ({ neon }));
vi.mock('../../../server/env.js', () => ({
  getDatabaseUrl: databaseUrl,
  getAuthSecret: authSecret,
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-05-01T12:00:20.000Z'));
  vi.stubEnv('VERCEL', '');
  query.mockReset().mockResolvedValue([{ request_count: 1 }]);
  neon.mockReset().mockReturnValue({ query });
  databaseUrl.mockReset().mockReturnValue('postgres://fixture-db.invalid/careeros');
  authSecret.mockReset().mockReturnValue('fixture-only-signing-material');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('local sliding window', () => {
  it('limits one client independently of the next and admits it after the earliest request ages out', async () => {
    const { SlidingWindowRateLimiter } = await import('../../../server/rateLimiter.js');
    const quota = new SlidingWindowRateLimiter(2, 10_000);
    expect(quota.consume('student-1')).toEqual({ allowed: true, retryAfterSeconds: 0 });
    vi.advanceTimersByTime(2000);
    expect(quota.consume('student-1').allowed).toBe(true);
    expect(quota.consume('student-1')).toEqual({ allowed: false, retryAfterSeconds: 8 });
    expect(quota.consume('student-2').allowed).toBe(true);
    vi.advanceTimersByTime(8000);
    expect(quota.consume('student-1').allowed).toBe(true);
  });

  it('uses the direct socket identity outside Vercel', async () => {
    const { getClientRateLimitKey } = await import('../../../server/rateLimiter.js');
    const headers = new Headers({ 'x-forwarded-for': '8.8.8.8' });
    expect(getClientRateLimitKey(headers, '127.0.0.1')).toBe('127.0.0.1');
    expect(getClientRateLimitKey(headers, 'invalid-address')).toBe('unknown');
  });

  it('prunes expired empty buckets and caps total distinct clients in one window', async () => {
    const { SlidingWindowRateLimiter } = await import('../../../server/rateLimiter.js');
    const quota = new SlidingWindowRateLimiter(1, 5_000);
    expect(quota.consume('ephemeral-student').allowed).toBe(true);
    vi.advanceTimersByTime(6_000);
    for (let i = 0; i < 10_000; i++) {
      expect(quota.consume(`client-${i}`).allowed).toBe(true);
    }
    expect(quota.consume('ephemeral-student')).toEqual({ allowed: false, retryAfterSeconds: 5 });
  });
});

describe('shared Vercel quota with mocked Neon', () => {
  it('accepts a single valid Vercel-provided address and rejects an ambiguous list', async () => {
    vi.stubEnv('VERCEL', '1');
    const { getClientRateLimitKey } = await import('../../../server/rateLimiter.js');
    expect(getClientRateLimitKey(new Headers({ 'x-vercel-forwarded-for': '2606:4700::1' })))
      .toBe('2606:4700::1');
    expect(getClientRateLimitKey(new Headers({ 'x-vercel-forwarded-for': '8.8.8.8, 1.1.1.1' })))
      .toBe('unknown');
  });

  it('honors the shared quota response and binds a scoped pseudonymous client identifier', async () => {
    vi.stubEnv('VERCEL', '1');
    query.mockResolvedValueOnce([{ request_count: 20 }]).mockResolvedValueOnce([]);
    const { consumeRateLimit } = await import('../../../server/rateLimiter.js');
    expect(await consumeRateLimit('ai', '8.8.8.8')).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(await consumeRateLimit('ai', '8.8.8.8')).toEqual({ allowed: false, retryAfterSeconds: 40 });
    const [[sql, parameters, options], [, subsequentParameters]] = query.mock.calls;
    expect(sql).toContain('ON CONFLICT (scope, client_key) DO UPDATE');
    expect(parameters[0]).toBe('ai');
    expect(parameters[1]).toMatch(/^[a-f0-9]{64}$/);
    expect(parameters[1]).not.toContain('8.8.8.8');
    expect(subsequentParameters[1]).toBe(parameters[1]);
    expect(options.fetchOptions.signal).toBeInstanceOf(AbortSignal);
  });

  it('uses a bounded local fallback during a shared-store outage and retries after the cooldown', async () => {
    vi.stubEnv('VERCEL', '1');
    query.mockRejectedValueOnce(new Error('Fixture Neon outage'));
    const { consumeRateLimit } = await import('../../../server/rateLimiter.js');
    for (let call = 0; call < 8; call++) {
      expect((await consumeRateLimit('ai', '8.8.8.8')).allowed).toBe(true);
    }
    expect((await consumeRateLimit('ai', '8.8.8.8')).allowed).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(16_000);
    expect((await consumeRateLimit('ai', '1.1.1.1')).allowed).toBe(true);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('keeps unconfigured Guest mode functional without attempting to open a Neon connection', async () => {
    vi.stubEnv('VERCEL', '1');
    databaseUrl.mockReturnValue(null);
    const { consumeRateLimit } = await import('../../../server/rateLimiter.js');
    expect((await consumeRateLimit('ai', '8.8.8.8')).allowed).toBe(true);
    expect(neon).not.toHaveBeenCalled();
  });
});
