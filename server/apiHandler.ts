import type { ZodType } from 'zod';
import { loadAccountState, saveAccountState } from './accountRepository.js';
import {
  ensureAuthAndAppSchema,
  getAuthAvailability,
  getAuthInstance,
  getAuthenticatedUserFromHeaders,
  resolveTrustedOrigins,
  type AuthenticatedUser,
} from './auth.js';
import {
  AiServiceError,
  generateCareerIntelligence,
  resolveAiRuntimeConfig,
  resolveConfiguredAiProviders,
} from './careerAiService.js';
import { loadLocalEnvFile } from './env.js';
import { consumeRateLimit, getClientRateLimitKey } from './rateLimiter.js';
import { generateOrEvaluateReadiness } from './readinessService.js';
import {
  AccountStatePutSchema,
  IntelligenceRequestSchema,
  ReadinessRequestSchema,
} from './schemas.js';

export const AI_MAX_BODY_BYTES = 48 * 1024;
export const ACCOUNT_MAX_BODY_BYTES = 256 * 1024;
export const AUTH_MAX_BODY_BYTES = 16 * 1024;

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
} as const;

const MAX_CONCURRENT_GENERATIONS = 8;
const GENERATION_TIMEOUT_MS = 38_000;
const RETRY_AFTER_BUSY_SECONDS = '5';
const CLIENT_CLOSED_REQUEST_STATUS = 499;
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
let activeGenerations = 0;

export function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(body, {
    status,
    headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

export function payloadTooLarge(): AiServiceError {
  return new AiServiceError('Request payload too large.', 413, 'PAYLOAD_TOO_LARGE');
}

function asErrorResponse(error: AiServiceError): Response {
  return jsonResponse(error.statusCode, { error: error.message, code: error.code });
}

async function readBoundedBody(
  req: Request,
  maxBytes: number,
  signal = req.signal,
): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(req.headers.get('content-length')) > maxBytes) throw payloadTooLarge();
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  const onAbort = () => {
    void reader.cancel(signal.reason).catch(() => undefined);
  };
  signal.addEventListener('abort', onAbort, { once: true });
  let size = 0;
  try {
    signal.throwIfAborted();
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        onAbort();
        throw payloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function readBoundedJson(
  req: Request,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<unknown> {
  const contentType = req.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new AiServiceError(
      'Content-Type must be application/json.',
      415,
      'UNSUPPORTED_MEDIA_TYPE',
    );
  }
  const body = await readBoundedBody(req, maxBytes, signal);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)) as unknown;
  } catch {
    throw new AiServiceError('Malformed JSON payload.', 400, 'INVALID_JSON');
  }
}

function rateLimited(seconds: number): Response {
  return jsonResponse(
    429,
    {
      error: 'Too many requests. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    },
    { 'Retry-After': String(seconds) },
  );
}

export async function handleHealthWebRequest(): Promise<Response> {
  loadLocalEnvFile();
  const primaryConfig = resolveAiRuntimeConfig();
  const providers = resolveConfiguredAiProviders();
  const authStatus = getAuthAvailability();

  return jsonResponse(200, {
    ok: true,
    aiConfigured: Boolean(primaryConfig.provider && primaryConfig.apiKey),
    provider: primaryConfig.provider,
    model: primaryConfig.model,
    fallbackAvailable: providers.length > 1,
    authConfigured: authStatus.configured,
    databaseConfigured: authStatus.databaseConfigured,
  });
}

function withSecurityResponseHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, headers });
}

export async function handleAuthWebRequest(
  req: Request,
  fallbackIp = 'unknown',
): Promise<Response> {
  loadLocalEnvFile();
  const auth = getAuthInstance();
  const availability = getAuthAvailability();
  if (!auth || !availability.configured) {
    return jsonResponse(503, {
      error:
        availability.missingReason ??
        'Registered account authentication is not configured on this server.',
      code: 'AUTH_NOT_CONFIGURED',
    });
  }

  try {
    let request = req;
    if (!SAFE_HTTP_METHODS.has(req.method)) {
      if (invalidMutationOrigin(req)) {
        return jsonResponse(403, { error: 'Untrusted request origin.', code: 'INVALID_ORIGIN' });
      }
      const rate = await consumeRateLimit('auth', getClientRateLimitKey(req.headers, fallbackIp));
      if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);
      if (req.body) {
        const body = await readBoundedBody(req, AUTH_MAX_BODY_BYTES);
        request = new Request(req.url, {
          method: req.method,
          headers: req.headers,
          body,
          signal: req.signal,
        });
      }
    }

    if (process.env.VERCEL !== '1') await ensureAuthAndAppSchema();
    return withSecurityResponseHeaders(await auth.handler(request));
  } catch (error) {
    if (error instanceof AiServiceError) return asErrorResponse(error);
    console.error('[CareerOS Auth] Could not complete the authentication request.');
    return jsonResponse(500, {
      error: 'Authentication service encountered a database or configuration error.',
      code: 'AUTH_SERVICE_ERROR',
    });
  }
}

function mapAiRequestError(error: unknown, clientAborted: boolean, timedOut: boolean): Response {
  if (clientAborted) {
    return jsonResponse(CLIENT_CLOSED_REQUEST_STATUS, {
      error: 'Request cancelled.',
      code: 'REQUEST_ABORTED',
    });
  }
  if (timedOut) {
    return jsonResponse(504, {
      error: 'The AI service took too long to respond. Please retry shortly.',
      code: 'AI_TIMEOUT',
    });
  }
  if (error instanceof AiServiceError) return asErrorResponse(error);
  console.error('[CareerOS AI] Could not complete the generation request.');
  return jsonResponse(500, {
    error: 'Unexpected server error while generating career guidance.',
    code: 'INTERNAL_ERROR',
  });
}

async function handleAiWebRequest<T>(
  req: Request,
  fallbackIp: string,
  schema: ZodType<T>,
  generate: (value: T, signal: AbortSignal) => Promise<unknown>,
  invalidRequest: { error: string; code: string },
): Promise<Response> {
  loadLocalEnvFile();
  const rate = await consumeRateLimit('ai', getClientRateLimitKey(req.headers, fallbackIp));
  if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);
  if (activeGenerations >= MAX_CONCURRENT_GENERATIONS) {
    return jsonResponse(
      503,
      {
        error: 'The AI service is temporarily busy. Please retry shortly.',
        code: 'SERVER_BUSY',
      },
      { 'Retry-After': RETRY_AFTER_BUSY_SECONDS },
    );
  }

  const deadline = AbortSignal.timeout(GENERATION_TIMEOUT_MS);
  const signal = AbortSignal.any([deadline, req.signal]);
  activeGenerations += 1;
  try {
    const payload = schema.safeParse(await readBoundedJson(req, AI_MAX_BODY_BYTES, signal));
    if (!payload.success) return jsonResponse(400, invalidRequest);
    const result = await generate(payload.data, signal);
    signal.throwIfAborted();
    return jsonResponse(200, result);
  } catch (error) {
    return mapAiRequestError(error, req.signal.aborted, deadline.aborted);
  } finally {
    activeGenerations -= 1;
  }
}

export function handleCareerIntelligenceWebRequest(
  req: Request,
  fallbackIp = 'unknown',
): Promise<Response> {
  return handleAiWebRequest(
    req,
    fallbackIp,
    IntelligenceRequestSchema,
    generateCareerIntelligence,
    {
      error: 'Invalid student profile payload.',
      code: 'INVALID_PROFILE',
    },
  );
}

export function handleReadinessWebRequest(req: Request, fallbackIp = 'unknown'): Promise<Response> {
  return handleAiWebRequest(req, fallbackIp, ReadinessRequestSchema, generateOrEvaluateReadiness, {
    error: 'Invalid readiness assessment payload.',
    code: 'INVALID_READINESS_PAYLOAD',
  });
}

function invalidMutationOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const fetchSite = req.headers.get('sec-fetch-site');
  if (origin === null) return fetchSite !== null && fetchSite !== 'same-origin';
  const standaloneOrigin =
    process.env.VERCEL !== '1' && !process.env.BETTER_AUTH_URL?.trim()
      ? new URL(req.url).origin
      : null;
  return origin !== standaloneOrigin && !resolveTrustedOrigins().includes(origin);
}

function accountAvailabilityError(): Response | null {
  loadLocalEnvFile();
  const availability = getAuthAvailability();
  if (availability.configured) return null;
  return jsonResponse(503, {
    error:
      availability.missingReason ?? 'Registered account storage is not configured on this server.',
    code: 'DATABASE_NOT_CONFIGURED',
  });
}

async function handleAccountStateRequest(
  req: Request,
  fallbackIp: string,
  operation: 'access' | 'update',
): Promise<Response> {
  const unavailable = accountAvailabilityError();
  if (unavailable) return unavailable;
  const isUpdate = operation === 'update';
  if (isUpdate && invalidMutationOrigin(req)) {
    return jsonResponse(403, { error: 'Untrusted request origin.', code: 'INVALID_ORIGIN' });
  }
  const rate = await consumeRateLimit('account', getClientRateLimitKey(req.headers, fallbackIp));
  if (!rate.allowed) return rateLimited(rate.retryAfterSeconds);

  try {
    const user = await getAuthenticatedUserFromHeaders(req.headers);
    if (!user) {
      return jsonResponse(401, {
        error: `Authentication required to ${operation} saved account state.`,
        code: 'UNAUTHORIZED',
      });
    }

    if (isUpdate) return await updateRequestedAccountState(req, user);
    const state = await loadAccountState(user.id);
    return jsonResponse(200, { user, state });
  } catch (error) {
    if (isUpdate) {
      if (error instanceof AiServiceError) return asErrorResponse(error);
      console.error('[CareerOS Account] Could not write saved account state.');
      return jsonResponse(503, {
        error: 'Unable to save account state to database.',
        code: 'ACCOUNT_SAVE_FAILED',
      });
    }
    console.error('[CareerOS Account] Could not load saved account state.');
    return jsonResponse(503, {
      error: 'Unable to load saved account state from database.',
      code: 'ACCOUNT_LOAD_FAILED',
    });
  }
}

async function updateRequestedAccountState(
  req: Request,
  user: AuthenticatedUser,
): Promise<Response> {
  const payload = AccountStatePutSchema.safeParse(
    await readBoundedJson(req, ACCOUNT_MAX_BODY_BYTES),
  );
  if (!payload.success) {
    return jsonResponse(400, {
      error: 'Invalid account state update payload.',
      code: 'INVALID_ACCOUNT_PAYLOAD',
    });
  }
  if (payload.data.expectedUserId !== undefined && payload.data.expectedUserId !== user.id) {
    return jsonResponse(409, {
      error: 'Signed-in account changed before your update could be saved.',
      code: 'ACCOUNT_SESSION_MISMATCH',
    });
  }

  const state = await saveAccountState(user.id, payload.data);
  return jsonResponse(200, { user, state });
}

export function handleAccountStateGetWebRequest(
  req: Request,
  fallbackIp = 'unknown',
): Promise<Response> {
  return handleAccountStateRequest(req, fallbackIp, 'access');
}

export function handleAccountStatePutWebRequest(
  req: Request,
  fallbackIp = 'unknown',
): Promise<Response> {
  return handleAccountStateRequest(req, fallbackIp, 'update');
}
