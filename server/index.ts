import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import {
  ACCOUNT_MAX_BODY_BYTES,
  AI_MAX_BODY_BYTES,
  AUTH_MAX_BODY_BYTES,
  SECURITY_HEADERS,
  handleAccountStateGetWebRequest,
  handleAccountStatePutWebRequest,
  handleAuthWebRequest,
  handleCareerIntelligenceWebRequest,
  handleHealthWebRequest,
  handleReadinessWebRequest,
  jsonResponse,
  payloadTooLarge,
} from './apiHandler.js';
import { AiServiceError } from './careerAiService.js';
import { loadLocalEnvFile } from './env.js';

loadLocalEnvFile();

const DEFAULT_SERVER_PORT = 8080;
const STATIC_ASSET_MAX_AGE_SECONDS = 86_400;
const IMMUTABLE_ASSET_MAX_AGE_SECONDS = 31_536_000;
const PORT = Number(process.env.PORT) || DEFAULT_SERVER_PORT;
const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

const ASSET_EXTENSION_RE =
  /\.(?:js|mjs|css|map|woff2?|ttf|svg|png|jpg|jpeg|webp|ico|json)$/i;

const DOCUMENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";

function applySecurityHeaders(res: ServerResponse): void {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
  res.setHeader('Content-Security-Policy', DOCUMENT_SECURITY_POLICY);
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  if (res.writableEnded) return;
  applySecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendTextError(
  res: ServerResponse,
  statusCode: number,
  message: string,
): void {
  if (res.writableEnded) return;
  applySecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(message);
}

async function readNodeBodyBuffer(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  if (Number(req.headers['content-length']) > maxBytes) {
    req.resume();
    throw payloadTooLarge();
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > maxBytes) {
      req.resume();
      throw payloadTooLarge();
    }
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, size);
}

async function nodeReqToWebRequest(req: IncomingMessage, maxBytes = 0): Promise<Request> {
  const host = req.headers.host || `127.0.0.1:${PORT}`;
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'http';
  const url = new URL(req.url || '/', `${proto}://${host}`);
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    }
  }

  const method = (req.method || 'GET').toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await readNodeBodyBuffer(req, maxBytes) : undefined;

  return new Request(url.toString(), {
    method,
    headers,
    ...(body ? { body: new Uint8Array(body) } : {}),
  });
}

async function writeWebResponseToNode(
  webRes: Response,
  res: ServerResponse,
): Promise<void> {
  if (res.writableEnded) return;
  res.statusCode = webRes.status;

  const setCookies =
    typeof webRes.headers.getSetCookie === 'function'
      ? webRes.headers.getSetCookie()
      : [];

  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });

  if (setCookies.length > 0) {
    res.setHeader('set-cookie', setCookies);
  }

  const arrayBuffer = await webRes.arrayBuffer();
  res.end(Buffer.from(arrayBuffer));
}

async function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const fallbackIp = req.socket.remoteAddress;

  if (pathname.startsWith('/api/auth/') || pathname === '/api/auth') {
    const webReq = await nodeReqToWebRequest(req, AUTH_MAX_BODY_BYTES);
    const webRes = await handleAuthWebRequest(webReq, fallbackIp);
    await writeWebResponseToNode(webRes, res);
    return;
  }

  if (pathname === '/api/health' && method === 'GET') {
    const webRes = await handleHealthWebRequest();
    await writeWebResponseToNode(webRes, res);
    return;
  }

  if (pathname === '/api/career/intelligence' && method === 'POST') {
    const webReq = await nodeReqToWebRequest(req, AI_MAX_BODY_BYTES);
    const webRes = await handleCareerIntelligenceWebRequest(webReq, fallbackIp);
    await writeWebResponseToNode(webRes, res);
    return;
  }

  if (pathname === '/api/career/readiness' && method === 'POST') {
    const webReq = await nodeReqToWebRequest(req, AI_MAX_BODY_BYTES);
    const webRes = await handleReadinessWebRequest(webReq, fallbackIp);
    await writeWebResponseToNode(webRes, res);
    return;
  }

  if (pathname === '/api/account/state' && method === 'GET') {
    const webReq = await nodeReqToWebRequest(req);
    const webRes = await handleAccountStateGetWebRequest(webReq, fallbackIp);
    await writeWebResponseToNode(webRes, res);
    return;
  }

  if (pathname === '/api/account/state' && method === 'PUT') {
    const webReq = await nodeReqToWebRequest(req, ACCOUNT_MAX_BODY_BYTES);
    const webRes = await handleAccountStatePutWebRequest(webReq, fallbackIp);
    await writeWebResponseToNode(webRes, res);
    return;
  }

  sendJson(res, 404, { error: 'API route not found.', code: 'NOT_FOUND' });
}

async function serveStaticFile(
  res: ServerResponse,
  pathname: string,
): Promise<void> {
  if (!existsSync(DIST_DIR)) {
    sendJson(res, 503, {
      error: 'Frontend build output (dist/) not found. Run npm run build first.',
      code: 'DIST_MISSING',
    });
    return;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendTextError(res, 400, 'Bad Request');
    return;
  }

  const pathFromRoot = decodedPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const candidatePath = resolve(DIST_DIR, pathFromRoot || 'index.html');
  if (candidatePath !== DIST_DIR && !candidatePath.startsWith(DIST_DIR + sep)) {
    sendTextError(res, 403, 'Forbidden');
    return;
  }

  try {
    const fileStats = await stat(candidatePath);
    if (fileStats.isFile()) {
      const ext = extname(candidatePath).toLowerCase();
      const content = await readFile(candidatePath);
      applySecurityHeaders(res);
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
      if (pathname.startsWith('/assets/')) {
        res.setHeader('Cache-Control', `public, max-age=${IMMUTABLE_ASSET_MAX_AGE_SECONDS}, immutable`);
      } else if (ext === '.html') {
        res.setHeader('Cache-Control', 'no-cache');
      } else {
        res.setHeader('Cache-Control', `public, max-age=${STATIC_ASSET_MAX_AGE_SECONDS}`);
      }
      res.end(content);
      return;
    }
  } catch {
    // Missing exact file: return 404 for asset requests, SPA fallback for navigation routes
  }

  if (ASSET_EXTENSION_RE.test(pathname)) {
    sendTextError(res, 404, 'Not found');
    return;
  }

  const indexPath = join(DIST_DIR, 'index.html');
  const html = await readFile(indexPath);
  applySecurityHeaders(res);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end(html);
}

const server = createServer((req, res) => {
  const host = req.headers.host || '127.0.0.1';
  let pathname = '/';
  try {
    pathname = new URL(req.url || '/', `http://${host}`).pathname;
  } catch {
    sendJson(res, 400, { error: 'Invalid request URL.', code: 'BAD_URL' });
    return;
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    void handleApiRequest(req, res, pathname).catch((error) => {
      if (error instanceof AiServiceError) {
        void writeWebResponseToNode(
          jsonResponse(error.statusCode, { error: error.message, code: error.code }),
          res,
        ).catch(() => res.end());
        return;
      }
      console.error('[CareerOS Server] Could not serve the API request.');
      sendJson(res, 500, {
        error: 'Unexpected server error.',
        code: 'INTERNAL_ERROR',
      });
    });
    return;
  }

  void serveStaticFile(res, pathname).catch(() => {
    console.error('[CareerOS Server] Could not serve the requested static file.');
    sendTextError(res, 500, 'Internal Server Error');
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`CareerOS server listening on http://0.0.0.0:${PORT}`);
});
