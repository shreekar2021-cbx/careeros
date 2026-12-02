import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let envLoaded = false;

/**
 * Safely loads root `.env` key-value pairs into `process.env` when absent.
 * Idempotent across local Node, CLI scripts, and serverless invocations.
 */
export function loadLocalEnvFile(): void {
  if (envLoaded || process.env.VERCEL === '1' || process.env.NODE_ENV === 'test') return;
  envLoaded = true;

  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;

  try {
    const content = readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Ignore unreadable .env gracefully
  }
}

export function getDatabaseUrl(): string | null {
  loadLocalEnvFile();
  const value =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    '';
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'postgresql:' || parsed.protocol === 'postgres:') && parsed.hostname
      ? value
      : null;
  } catch {
    return null;
  }
}

export function getAuthSecret(): string | null {
  loadLocalEnvFile();
  const value =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    '';
  return value.length >= 32 ? value : null;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function isAuthConfigured(): boolean {
  return Boolean(getDatabaseUrl() && getAuthSecret());
}
