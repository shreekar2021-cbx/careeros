import { once } from 'node:events';
import { request as httpRequest, type RequestListener, type Server } from 'node:http';
import { basename, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const listener = vi.hoisted(() => ({ server: undefined as Server | undefined }));
const distDirectory = resolve('dist');
const pageHtml = '<!doctype html><title>CareerOS static fixture</title>';
const scriptContent = 'export const marker = "fixture";';

vi.mock('node:http', async (importOriginal) => {
  const http = await importOriginal<typeof import('node:http')>();
  return {
    ...http,
    createServer: (handle: RequestListener) => {
      const server = http.createServer(handle);
      const listen = server.listen.bind(server);
      server.listen = ((_port: number, _host: string, onListen: () => void) =>
        listen(0, '127.0.0.1', onListen)) as typeof server.listen;
      listener.server = server;
      return server;
    },
  };
});

vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return {
    ...fs,
    existsSync: (path: Parameters<typeof fs.existsSync>[0]) =>
      path === distDirectory || fs.existsSync(path),
  };
});

vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...fs,
    stat: async (path: string) => {
      if ([distDirectory, resolve(distDirectory, 'index.html'), resolve(distDirectory, 'assets/fixture.js')].includes(path)) {
        return { isFile: () => path !== distDirectory };
      }
      throw Object.assign(new Error('Fixture file unavailable'), { code: 'ENOENT' });
    },
    readFile: async (path: string) => {
      const file = basename(path);
      if (file === 'index.html') return Buffer.from(pageHtml);
      if (file === 'fixture.js') return Buffer.from(scriptContent);
      throw Object.assign(new Error('Fixture file unavailable'), { code: 'ENOENT' });
    },
  };
});

let base: string;

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'test');
  for (const name of [
    'VERCEL', 'DATABASE_URL', 'POSTGRES_URL', 'BETTER_AUTH_SECRET',
    'AUTH_SECRET', 'GROQ_API_KEY', 'GEMINI_API_KEY',
  ]) vi.stubEnv(name, '');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  await import('../../server/index.js');
  const server = listener.server!;
  if (!server.listening) await once(server, 'listening');
  const address = server.address();
  if (typeof address !== 'object' || !address) throw new Error('Fixture server failed to bind.');
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((complete) => {
    if (!listener.server) complete();
    else listener.server.close(() => complete());
  });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('standalone Node HTTP transport using fixture static files', () => {
  it('serves the SPA on direct navigation with a document CSP and serves immutable assets', async () => {
    const [deepLink, asset] = await Promise.all([
      fetch(base + '/roadmap'), fetch(base + '/assets/fixture.js'),
    ]);
    expect(deepLink.status).toBe(200);
    expect(deepLink.headers.get('Content-Security-Policy')).toContain("object-src 'none'");
    expect(deepLink.headers.get('Content-Type')).toContain('text/html');
    expect(await deepLink.text()).toBe(pageHtml);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('Content-Type')).toContain('application/javascript');
    expect(asset.headers.get('Cache-Control')).toContain('immutable');
    expect(await asset.text()).toBe(scriptContent);
  });

  it('keeps missing assets and unknown APIs out of the SPA fallback', async () => {
    const missingAsset = await fetch(base + '/assets/missing.js');
    expect(missingAsset.status).toBe(404);
    expect(missingAsset.headers.get('Content-Type')).toContain('text/plain');
    const unknownApi = await fetch(base + '/api/unknown');
    expect(unknownApi.status).toBe(404);
    expect(await unknownApi.json()).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('preserves health, account and auth service status across the HTTP adapter', async () => {
    const health = await fetch(base + '/api/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({
      ok: true, aiConfigured: false, authConfigured: false, databaseConfigured: false,
    });
    const auth = await fetch(base + '/api/auth/get-session');
    expect(auth.status).toBe(503);
    expect(await auth.json()).toMatchObject({ code: 'AUTH_NOT_CONFIGURED' });
    const account = await fetch(base + '/api/account/state');
    expect(account.status).toBe(503);
    expect(await account.json()).toMatchObject({ code: 'DATABASE_NOT_CONFIGURED' });
  });

  it('returns bounded JSON errors for malformed and oversized POST requests', async () => {
    const malformed = await fetch(base + '/api/career/intelligence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toMatchObject({ code: 'INVALID_JSON' });
    const oversized = await fetch(base + '/api/career/readiness', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ padding: 'a'.repeat(50_000) }),
    });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });

  it('serves exact root index.html, blocks traversal/bad encoding, and returns 404 on wrong API methods', async () => {
    const port = Number(new URL(base).port);
    const sendRaw = (path: string) =>
      new Promise<{ status: number; body: string; cache: string | undefined }>((resolveReq) => {
        const req = httpRequest({ hostname: '127.0.0.1', port, path, method: 'GET' }, (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => resolveReq({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
            cache: typeof res.headers['cache-control'] === 'string' ? res.headers['cache-control'] : undefined,
          }));
        });
        req.end();
      });

    const rootIndex = await sendRaw('/index.html');
    expect(rootIndex.status).toBe(200);
    expect(rootIndex.cache).toBe('no-cache');

    const traversal = await sendRaw('/%5c../package.json');
    expect(traversal.status).toBe(403);
    expect(traversal.body).toBe('Forbidden');

    const badEscape = await sendRaw('/%E0%A4%A');
    expect(badEscape.status).toBe(400);
    expect(badEscape.body).toBe('Bad Request');

    const wrongMethod = await fetch(base + '/api/career/intelligence', { method: 'GET' });
    expect(wrongMethod.status).toBe(404);
    expect(await wrongMethod.json()).toMatchObject({ code: 'NOT_FOUND' });
  });
});
