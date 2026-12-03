import { ensureAuthAndAppSchema, getAuthAvailability } from './auth.js';
import { getDbPool } from './db.js';
import { loadLocalEnvFile } from './env.js';

loadLocalEnvFile();
const directUrl = process.env.DATABASE_URL_UNPOOLED?.trim();
if (directUrl) process.env.DATABASE_URL = directUrl;

const availability = getAuthAvailability();
if (!availability.configured) {
  console.error(availability.missingReason);
  process.exitCode = 1;
} else {
  try {
    await ensureAuthAndAppSchema();
    console.log('CareerOS database schema is ready.');
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
    const safeCode = typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? ` (${code})` : '';
    console.error(`CareerOS database migration failed${safeCode}.`);
    process.exitCode = 1;
  } finally {
    await getDbPool()?.end();
  }
}
