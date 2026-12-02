import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAuthSecret,
  getDatabaseUrl,
  isAuthConfigured,
  isDatabaseConfigured,
} from '../../../server/env.js';
import { getAuthAvailability, resolveTrustedOrigins } from '../../../server/auth.js';

const database = 'postgresql://fixture-database.invalid/careeros';
const fixtureSecret = 'fixture-only-signing-material-abcd1234';
const envKeys = [
  'DATABASE_URL', 'POSTGRES_URL', 'BETTER_AUTH_SECRET', 'AUTH_SECRET',
  'BETTER_AUTH_URL', 'VERCEL_URL', 'VERCEL_PROJECT_PRODUCTION_URL',
];

beforeEach(() => {
  vi.stubEnv('VERCEL', '1');
  for (const key of envKeys) vi.stubEnv(key, '');
});

afterEach(() => vi.unstubAllEnvs());

describe('server configuration', () => {
  it('reports distinct auth availability for missing database and signing credentials', () => {
    expect(getAuthAvailability()).toMatchObject({
      configured: false, databaseConfigured: false, secretConfigured: false,
    });
    vi.stubEnv('BETTER_AUTH_SECRET', fixtureSecret);
    expect(getAuthAvailability()).toMatchObject({
      configured: false, databaseConfigured: false, secretConfigured: true,
    });
    vi.stubEnv('DATABASE_URL', database);
    expect(getAuthAvailability()).toMatchObject({
      configured: true, databaseConfigured: true, secretConfigured: true, missingReason: null,
    });
    vi.stubEnv('BETTER_AUTH_SECRET', 'short');
    expect(getAuthAvailability()).toMatchObject({
      configured: false, databaseConfigured: true, secretConfigured: false,
    });
  });

  it('accepts PostgreSQL URLs and sufficiently long signing material from fallback env variables', () => {
    vi.stubEnv('POSTGRES_URL', `  ${database}  `);
    vi.stubEnv('AUTH_SECRET', `  ${fixtureSecret}  `);
    expect(getDatabaseUrl()).toBe(database);
    expect(getAuthSecret()).toBe(fixtureSecret);
    expect(isDatabaseConfigured()).toBe(true);
    expect(isAuthConfigured()).toBe(true);
  });

  it.each(['not-a-url', 'https://fixture-database.invalid/careeros', 'postgresql:///careeros'])(
    'declines an invalid database connection setting: %s',
    (value) => {
      vi.stubEnv('DATABASE_URL', value);
      expect(getDatabaseUrl()).toBeNull();
      expect(isDatabaseConfigured()).toBe(false);
    },
  );
});

describe('authentication origins', () => {
  it.each(['http://careeros.test', 'https://student@careeros.test'])(
    'requires a credential-free HTTPS origin on Vercel: %s',
    (value) => {
      vi.stubEnv('DATABASE_URL', database);
      vi.stubEnv('BETTER_AUTH_SECRET', fixtureSecret);
      vi.stubEnv('BETTER_AUTH_URL', value);
      expect(getAuthAvailability()).toMatchObject({
        configured: false, databaseConfigured: true, secretConfigured: true,
      });
      expect(resolveTrustedOrigins()).toEqual([]);
    },
  );

  it('contains only configured origins on Vercel and normalizes a URL path away', () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://careeros.test/auth');
    vi.stubEnv('VERCEL_URL', 'deployment.careeros.test');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'primary.careeros.test');
    expect(new Set(resolveTrustedOrigins())).toEqual(new Set([
      'https://careeros.test',
      'https://deployment.careeros.test',
      'https://primary.careeros.test',
    ]));
  });

  it('retains local development origins and leaves a malformed configured value out', () => {
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('BETTER_AUTH_URL', 'not-a-url');
    const trusted = resolveTrustedOrigins();
    expect(trusted).toContain('http://localhost:5173');
    expect(trusted).toContain('http://127.0.0.1:8080');
    expect(trusted).not.toContain('not-a-url');
  });
});
