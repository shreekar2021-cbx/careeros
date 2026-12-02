-- CareerOS Neon Postgres Schema (Phase 1)
-- Note: Core auth tables ("user", "session", "account", "verification") are created
-- automatically via Better Auth's programmatic migration runner (`getMigrations`)
-- when `DATABASE_URL` and `BETTER_AUTH_SECRET` are configured.

CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
