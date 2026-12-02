import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  getDatabaseUrl: vi.fn(),
  createPool: vi.fn(),
  query: vi.fn(),
  on: vi.fn(),
}));

vi.mock('pg', () => ({
  Pool: class {
    query = fixture.query;
    on = fixture.on;

    constructor(options: unknown) {
      fixture.createPool(options);
    }
  },
}));

vi.mock('../../../server/env.js', () => ({ getDatabaseUrl: fixture.getDatabaseUrl }));

beforeEach(() => {
  vi.resetModules();
  fixture.getDatabaseUrl.mockReset().mockReturnValue('postgres://fixture.invalid/careeros');
  fixture.createPool.mockReset();
  fixture.on.mockReset();
  fixture.query.mockReset().mockResolvedValue({ rows: [] });
});

afterEach(() => vi.restoreAllMocks());

describe('database pool and schema initialization with a fixture PostgreSQL driver', () => {
  it('opens no pool when the database is unconfigured', async () => {
    fixture.getDatabaseUrl.mockReturnValue(null);
    const { getDbPool } = await import('../../../server/db.js');
    expect(getDbPool()).toBeNull();
    expect(fixture.createPool).not.toHaveBeenCalled();
  });

  it('reuses the pool for the same connection and bounds connection resources', async () => {
    const { getDbPool } = await import('../../../server/db.js');
    const initial = getDbPool();
    expect(getDbPool()).toBe(initial);
    expect(fixture.createPool).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      max: 5, connectionTimeoutMillis: 8_000,
    }));
    expect(fixture.on).toHaveBeenCalledWith('error', expect.any(Function));
    fixture.getDatabaseUrl.mockReturnValue('postgres://other-fixture.invalid/careeros');
    expect(getDbPool()).not.toBe(initial);
    expect(fixture.createPool).toHaveBeenCalledTimes(2);
  });

  it('shares one initialization across concurrent requests and uses additive schema statements', async () => {
    const { getDbPool, ensureCareerOsTables } = await import('../../../server/db.js');
    const pool = getDbPool()!;
    await Promise.all([ensureCareerOsTables(pool), ensureCareerOsTables(pool)]);
    expect(fixture.query).toHaveBeenCalledTimes(1);
    const [sql] = fixture.query.mock.calls[0];
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS careeros_user_profiles');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS careeros_readiness_assessments');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS careeros_rate_limits');
    expect(sql).toContain('PRIMARY KEY (scope, client_key)');
  });

  it('allows schema initialization to retry after a transient query failure', async () => {
    fixture.query.mockRejectedValueOnce(new Error('Fixture database outage'));
    const { getDbPool, ensureCareerOsTables } = await import('../../../server/db.js');
    const pool = getDbPool()!;
    await expect(ensureCareerOsTables(pool)).rejects.toThrow('Fixture database outage');
    await expect(ensureCareerOsTables(pool)).resolves.toBeUndefined();
    expect(fixture.query).toHaveBeenCalledTimes(2);
  });
});
