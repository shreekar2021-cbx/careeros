import { Pool } from 'pg';
import { getDatabaseUrl } from './env.js';

let poolInstance: Pool | null = null;
let poolConnectionString: string | null = null;
let appSchemaPromise: Promise<void> | null = null;

/**
 * Lazily returns a singleton PostgreSQL/Neon connection pool.
 * Returns null cleanly when `DATABASE_URL` is not configured so Guest and Demo
 * workflows continue operating without database credentials.
 */
export function getDbPool(): Pool | null {
  const connectionString = getDatabaseUrl();
  if (!connectionString) return null;

  if (poolInstance && poolConnectionString === connectionString) {
    return poolInstance;
  }

  poolInstance = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 8_000,
  });
  poolInstance.on('error', () => {
    console.error('[CareerOS Database] An idle database connection closed unexpectedly.');
  });
  poolConnectionString = connectionString;
  appSchemaPromise = null;

  return poolInstance;
}

/**
 * Ensures CareerOS application tables exist in Postgres/Neon.
 * Must run after Better Auth core tables (`"user"`) are present.
 */
export async function ensureCareerOsTables(pool: Pool): Promise<void> {
  if (!appSchemaPromise) {
    appSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS careeros_user_profiles (
          user_id TEXT PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
          profile_json JSONB NOT NULL,
          active_career_id TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS careeros_user_plans (
          user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
          profile_fingerprint TEXT NOT NULL,
          career_id TEXT NOT NULL,
          plan_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, profile_fingerprint, career_id)
        );

        CREATE TABLE IF NOT EXISTS careeros_user_progress (
          user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
          career_id TEXT NOT NULL,
          completed_milestone_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          resource_statuses JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, career_id)
        );

        CREATE TABLE IF NOT EXISTS careeros_readiness_assessments (
          user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
          career_id TEXT NOT NULL,
          result_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, career_id)
        );

        CREATE TABLE IF NOT EXISTS careeros_rate_limits (
          scope TEXT NOT NULL,
          client_key TEXT NOT NULL,
          window_start TIMESTAMPTZ NOT NULL,
          request_count SMALLINT NOT NULL CHECK (request_count > 0),
          PRIMARY KEY (scope, client_key)
        );

        CREATE INDEX IF NOT EXISTS careeros_rate_limits_window_idx
          ON careeros_rate_limits (window_start);
      `);
    })().catch((err) => {
      appSchemaPromise = null;
      throw err;
    });
  }

  await appSchemaPromise;
}
