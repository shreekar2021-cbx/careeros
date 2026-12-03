import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { neon } from '@neondatabase/serverless';
import { getAuthSecret, getDatabaseUrl } from './env.js';

const DEFAULT_MAX_REQUESTS = 15;
const RATE_WINDOW_MS = 60_000;
const MS_PER_SECOND = 1_000;
const MIN_RETRY_AFTER_MS = 1_000;
const MAX_LOCAL_BUCKETS = 10_000;
const CLEANUP_BATCH_LIMIT = 500;
const CLEANUP_INTERVAL_MS = 300_000;
const SHARED_QUOTA_TIMEOUT_MS = 2_000;
const SHARED_QUOTA_RETRY_COOLDOWN_MS = 15_000;

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private lastPruneAt = Date.now();

  constructor(maxRequests = DEFAULT_MAX_REQUESTS, windowMs = RATE_WINDOW_MS) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  consume(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    this.pruneIfNeeded(now);

    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key);
    // Limit memory when many new clients arrive during a single pruning window.
    if (!existing && this.buckets.size >= MAX_LOCAL_BUCKETS) {
      return { allowed: false, retryAfterSeconds: Math.ceil(this.windowMs / MS_PER_SECOND) };
    }
    const entry = existing ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldestInWindow = entry.timestamps[0] ?? now;
      const retryAfterMs = Math.max(MIN_RETRY_AFTER_MS, oldestInWindow + this.windowMs - now);
      this.buckets.set(key, entry);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / MS_PER_SECOND),
      };
    }

    entry.timestamps.push(now);
    this.buckets.set(key, entry);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private pruneIfNeeded(now: number): void {
    if (now - this.lastPruneAt < this.windowMs) return;
    this.lastPruneAt = now;
    const cutoff = now - this.windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      const active = entry.timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        entry.timestamps = active;
      }
    }
  }
}

const policies = {
  ai: { limit: 20, fallback: 8 },
  account: { limit: 60, fallback: 30 },
  auth: { limit: 30, fallback: 12 },
} as const;

type RateLimitScope = keyof typeof policies;
const localLimiters = {
  ai: new SlidingWindowRateLimiter(policies.ai.limit, RATE_WINDOW_MS),
  account: new SlidingWindowRateLimiter(policies.account.limit, RATE_WINDOW_MS),
  auth: new SlidingWindowRateLimiter(policies.auth.limit, RATE_WINDOW_MS),
};
const fallbackLimiters = {
  ai: new SlidingWindowRateLimiter(policies.ai.fallback, RATE_WINDOW_MS),
  account: new SlidingWindowRateLimiter(policies.account.fallback, RATE_WINDOW_MS),
  auth: new SlidingWindowRateLimiter(policies.auth.fallback, RATE_WINDOW_MS),
};
let sharedUnavailableUntil = 0;
let cleanupAfter = 0;

const consumeSharedQuota = `
  WITH expired AS (
    SELECT scope, client_key
    FROM careeros_rate_limits
    WHERE $4::boolean AND window_start < now() - interval '1 day'
      AND (scope, client_key) <> ($1, $2)
    ORDER BY window_start
    LIMIT ${CLEANUP_BATCH_LIMIT} FOR UPDATE SKIP LOCKED
  ), cleanup AS (
    DELETE FROM careeros_rate_limits old
    USING expired
    WHERE old.scope = expired.scope AND old.client_key = expired.client_key
  )
  INSERT INTO careeros_rate_limits AS quota (scope, client_key, window_start, request_count)
  VALUES ($1, $2, date_trunc('minute', statement_timestamp()), 1)
  ON CONFLICT (scope, client_key) DO UPDATE SET
    window_start = GREATEST(quota.window_start, EXCLUDED.window_start),
    request_count = CASE
      WHEN quota.window_start < EXCLUDED.window_start THEN 1
      ELSE quota.request_count + 1
    END
  WHERE quota.window_start < EXCLUDED.window_start OR quota.request_count < $3
  RETURNING request_count
`;

export function getClientRateLimitKey(headers: Headers, socketIp = 'unknown'): string {
  const ip = process.env.VERCEL === '1'
    ? headers.get('x-vercel-forwarded-for')?.trim() || headers.get('x-forwarded-for')?.trim()
    : socketIp;
  return ip && isIP(ip) ? ip : 'unknown';
}

export async function consumeRateLimit(scope: RateLimitScope, key: string) {
  const local = localLimiters[scope].consume(key);
  if (!local.allowed || process.env.VERCEL !== '1') return local;

  const databaseUrl = getDatabaseUrl();
  const secret = getAuthSecret();
  if (!databaseUrl || !secret) return fallbackLimiters[scope].consume(key);
  if (Date.now() < sharedUnavailableUntil) return fallbackLimiters[scope].consume(key);

  const clientKey = createHmac('sha256', secret)
    .update(`careeros-quota:v1:${scope}:${key}`)
    .digest('hex');
  const now = Date.now();
  const cleanup = now >= cleanupAfter;
  if (cleanup) cleanupAfter = now + CLEANUP_INTERVAL_MS;

  try {
    const rows = await neon(databaseUrl).query(consumeSharedQuota, [
      scope, clientKey, policies[scope].limit, cleanup,
    ], {
      fetchOptions: { signal: AbortSignal.timeout(SHARED_QUOTA_TIMEOUT_MS) },
    });
    const remainingWindowMs = RATE_WINDOW_MS - (Date.now() % RATE_WINDOW_MS);
    return {
      allowed: rows.length > 0,
      retryAfterSeconds: rows.length ? 0 : Math.max(1, Math.ceil(remainingWindowMs / MS_PER_SECOND)),
    };
  } catch {
    const failedAt = Date.now();
    if (failedAt >= sharedUnavailableUntil) {
      sharedUnavailableUntil = failedAt + SHARED_QUOTA_RETRY_COOLDOWN_MS;
      console.warn('[CareerOS Rate Limit] Shared quota store unavailable. Applying local fallback limits.');
    }
    return fallbackLimiters[scope].consume(key);
  }
}
