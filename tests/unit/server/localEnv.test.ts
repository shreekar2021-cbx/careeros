import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { existsSync, readFileSync } = vi.hoisted(() => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
}));

vi.mock('node:fs', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:fs')>(),
  existsSync,
  readFileSync,
}));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('CAREEROS_FIXTURE_SETTING', '');
  vi.stubEnv('CAREEROS_FIXTURE_OVERRIDE', 'process value');
  existsSync.mockReset().mockReturnValue(true);
  readFileSync.mockReset().mockReturnValue([
    '# Fixture environment',
    'malformed line',
    'CAREEROS_FIXTURE_SETTING = "local value=with equals"',
    "CAREEROS_FIXTURE_OVERRIDE='file value'",
    '',
  ].join('\n'));
});

afterEach(() => vi.unstubAllEnvs());

describe('local environment loader with a fixture filesystem', () => {
  it('loads a local file once and keeps explicit process settings', async () => {
    const { loadLocalEnvFile } = await import('../../../server/env.js');
    loadLocalEnvFile();
    loadLocalEnvFile();
    expect(readFileSync).toHaveBeenCalledTimes(1);
    expect(process.env.CAREEROS_FIXTURE_SETTING).toBe('local value=with equals');
    expect(process.env.CAREEROS_FIXTURE_OVERRIDE).toBe('process value');
  });

  it.each([{ VERCEL: '1', NODE_ENV: 'production' }, { VERCEL: '', NODE_ENV: 'test' }])(
    'skips loading local dotenv in %j',
    async ({ VERCEL, NODE_ENV }) => {
      vi.stubEnv('VERCEL', VERCEL);
      vi.stubEnv('NODE_ENV', NODE_ENV);
      const { loadLocalEnvFile } = await import('../../../server/env.js');
      loadLocalEnvFile();
      expect(existsSync).not.toHaveBeenCalled();
      expect(readFileSync).not.toHaveBeenCalled();
    },
  );

  it('lets the app start when the local dotenv file is missing', async () => {
    existsSync.mockReturnValueOnce(false);
    const { loadLocalEnvFile } = await import('../../../server/env.js');
    expect(() => loadLocalEnvFile()).not.toThrow();
    expect(readFileSync).not.toHaveBeenCalled();
  });
});
