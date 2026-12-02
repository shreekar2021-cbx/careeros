import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { ensureCareerOsTables, getDbPool } from './db.js';
import { getAuthSecret, getDatabaseUrl, loadLocalEnvFile } from './env.js';

export interface AuthAvailability {
  configured: boolean;
  databaseConfigured: boolean;
  secretConfigured: boolean;
  missingReason: string | null;
}

export function getAuthAvailability(): AuthAvailability {
  const databaseConfigured = Boolean(getDatabaseUrl());
  const secretConfigured = Boolean(getAuthSecret());

  if (!databaseConfigured && !secretConfigured) {
    return {
      configured: false,
      databaseConfigured,
      secretConfigured,
      missingReason:
        'DATABASE_URL and BETTER_AUTH_SECRET are not configured on this server.',
    };
  }

  if (!databaseConfigured) {
    return {
      configured: false,
      databaseConfigured,
      secretConfigured,
      missingReason: 'DATABASE_URL is not configured on this server.',
    };
  }

  if (!secretConfigured) {
    return {
      configured: false,
      databaseConfigured,
      secretConfigured,
      missingReason:
        'BETTER_AUTH_SECRET (minimum 32 characters) is not configured on this server.',
    };
  }

  const configuredUrl = process.env.BETTER_AUTH_URL?.trim();
  if (configuredUrl && !parseTrustedOrigin(configuredUrl)) {
    return {
      configured: false,
      databaseConfigured,
      secretConfigured,
      missingReason: 'BETTER_AUTH_URL must be a valid application origin.',
    };
  }

  return {
    configured: true,
    databaseConfigured: true,
    secretConfigured: true,
    missingReason: null,
  };
}

let cachedAuthOptions: BetterAuthOptions | null = null;
let cachedAuthInstance: ReturnType<typeof betterAuth> | null = null;
let schemaBootstrapPromise: Promise<void> | null = null;

function parseTrustedOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    const allowedProtocol =
      parsed.protocol === 'https:' || (parsed.protocol === 'http:' && process.env.VERCEL !== '1');
    return allowedProtocol && !parsed.username && !parsed.password ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>();
  if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'production') {
    for (const port of [5173, 4173, 8080]) {
      origins.add(`http://localhost:${port}`);
      origins.add(`http://127.0.0.1:${port}`);
    }
  }

  const configuredUrl = process.env.BETTER_AUTH_URL?.trim();
  if (configuredUrl) {
    const configuredOrigin = parseTrustedOrigin(configuredUrl);
    if (configuredOrigin) origins.add(configuredOrigin);
  }

  if (process.env.VERCEL_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_URL.trim()}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }

  return Array.from(origins);
}

export function getAuthInstance(): ReturnType<typeof betterAuth> | null {
  loadLocalEnvFile();
  const availability = getAuthAvailability();
  if (!availability.configured) return null;

  const pool = getDbPool();
  const secret = getAuthSecret();
  if (!pool || !secret) return null;

  if (!cachedAuthInstance) {
    const vercelHost = process.env.VERCEL_ENV === 'production'
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      : process.env.VERCEL_URL;
    const explicitUrl = process.env.BETTER_AUTH_URL?.trim();
    const baseURL = explicitUrl ? parseTrustedOrigin(explicitUrl) : vercelHost && `https://${vercelHost}`;
    const options: BetterAuthOptions = {
      database: pool,
      secret,
      ...(baseURL ? { baseURL } : {}),
      ...(process.env.VERCEL === '1' ? { advanced: { useSecureCookies: true } } : {}),
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
        maxPasswordLength: 128,
      },
      session: {
        cookieCache: {
          enabled: true,
          maxAge: 300,
        },
      },
      rateLimit: {
        window: 60,
        max: 30,
      },
      logger: {
        level: 'error',
        log: () => console.error('[CareerOS Auth] Better Auth reported an internal error.'),
      },
      trustedOrigins: resolveTrustedOrigins,
    };

    cachedAuthOptions = options;
    cachedAuthInstance = betterAuth(options);
  }

  return cachedAuthInstance;
}

/**
 * Runs Better Auth core schema migrations + CareerOS table DDL idempotently
 * at most once per process when DB is configured.
 */
export async function ensureAuthAndAppSchema(): Promise<void> {
  const auth = getAuthInstance();
  const pool = getDbPool();
  if (!auth || !pool || !cachedAuthOptions) return;

  if (!schemaBootstrapPromise) {
    schemaBootstrapPromise = (async () => {
      const { runMigrations } = await getMigrations(cachedAuthOptions!);
      await runMigrations();
      await ensureCareerOsTables(pool);
    })().catch((err) => {
      schemaBootstrapPromise = null;
      throw err;
    });
  }

  await schemaBootstrapPromise;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

export async function getAuthenticatedUserFromHeaders(
  headers: Headers,
): Promise<AuthenticatedUser | null> {
  const auth = getAuthInstance();
  if (!auth) return null;

  if (process.env.VERCEL !== '1') await ensureAuthAndAppSchema();
  const sessionResult = await auth.api.getSession({ headers, query: { disableCookieCache: true } });
  if (!sessionResult?.user?.id) return null;

  return {
    id: sessionResult.user.id,
    email: sessionResult.user.email,
    name: sessionResult.user.name,
  };
}

