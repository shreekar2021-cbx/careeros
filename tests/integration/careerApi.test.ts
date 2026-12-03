import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  careerModelOutput,
  evaluateReadinessPayload,
  evaluationModelOutput,
  fixtureProfile,
  generateReadinessPayload,
  groqResponse,
  quizModelOutput,
} from '../fixtures/serverFixtures.js';

const { verifyUrl } = vi.hoisted(() => ({ verifyUrl: vi.fn() }));

vi.mock('better-auth', () => ({
  betterAuth: () => { throw new Error('Unexpected auth instance in career API tests.'); },
}));
vi.mock('better-auth/db/migration', () => ({
  getMigrations: () => { throw new Error('Unexpected auth migration in career API tests.'); },
}));

function unexpectedGeminiClient() {
  throw new Error('Unexpected Gemini client in Groq-only career API tests.');
}

vi.mock('@google/genai', () => ({ GoogleGenAI: unexpectedGeminiClient }));

vi.mock('../../server/resourceReachability.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../server/resourceReachability.js')>(),
  isUrlLiveReachable: verifyUrl,
}));
vi.mock('../../server/env.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../server/env.js')>(),
  loadLocalEnvFile: () => {},
  getAuthSecret: () => null,
  getDatabaseUrl: () => null,
}));

const mockedFetch = vi.fn<typeof fetch>();
const origin = 'https://careeros.test';
const jsonHeaders = { 'Content-Type': 'application/json' };

function request(path: string, body: unknown): Request {
  return new Request(new URL(path, origin), {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(body),
  });
}

async function careerHandler() {
  return (await import('../../api/career/intelligence.js')).POST;
}

async function readinessHandler() {
  return (await import('../../api/career/readiness.js')).POST;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('AI_PROVIDER', 'groq');
  vi.stubEnv('AI_MODEL', 'test-groq-model');
  vi.stubEnv('GROQ_MODEL', '');
  vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubGlobal('fetch', mockedFetch);
  mockedFetch.mockReset();
  verifyUrl.mockReset().mockResolvedValue(true);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('production API entrypoints with mocked providers', () => {
  it('returns health flags and security headers without key or connection details', async () => {
    const { GET } = await import('../../api/health.js');
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await response.json()).toMatchObject({
      ok: true,
      aiConfigured: true,
      provider: 'groq',
      model: 'test-groq-model',
      fallbackAvailable: false,
      authConfigured: false,
      databaseConfigured: false,
    });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('reports unconfigured AI without contacting a provider', async () => {
    vi.stubEnv('GROQ_API_KEY', '');
    const { GET } = await import('../../api/health.js');
    expect(await (await GET()).json()).toMatchObject({ aiConfigured: false, provider: null });
  });

  it('serves a validated career plan and orders its milestone sequence', async () => {
    mockedFetch.mockResolvedValueOnce(groqResponse({
      ...careerModelOutput,
      roadmap: [...careerModelOutput.roadmap.slice(2), ...careerModelOutput.roadmap.slice(0, 2)],
    }));
    const POST = await careerHandler();
    const response = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(response.status).toBe(200);
    const plan = await response.json();
    expect(plan).toMatchObject({
      source: 'groq',
      modelUsed: 'test-groq-model',
      selectedCareerId: 'data-analyst',
      recommendations: careerModelOutput.recommendations,
      roadmap: careerModelOutput.roadmap,
      firstLearningResource: careerModelOutput.firstLearningResource,
    });
    expect(verifyUrl).toHaveBeenCalledTimes(2);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const providerRequest = JSON.parse(String(mockedFetch.mock.calls[0][1]?.body));
    expect(JSON.stringify(providerRequest.messages)).toContain('Engineering & Computer Science');
    expect(JSON.stringify(providerRequest.messages)).not.toContain(fixtureProfile.id);
  });

  it('keeps a previously displayed recommendation selected when the user requests it', async () => {
    mockedFetch.mockResolvedValueOnce(groqResponse(careerModelOutput));
    const POST = await careerHandler();
    const response = await POST(request('/api/career/intelligence', {
      profile: fixtureProfile,
      preferredCareerId: 'research-analyst',
      preferredCareerTitle: 'Research Analyst',
      existingRecommendations: careerModelOutput.recommendations,
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      selectedCareerId: 'research-analyst',
      recommendations: careerModelOutput.recommendations,
    });
  });

  it('rejects a plan whose primary learning resource fails verification', async () => {
    verifyUrl.mockResolvedValueOnce(false);
    mockedFetch.mockResolvedValueOnce(groqResponse(careerModelOutput));
    const POST = await careerHandler();
    const response = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: 'AI_UNVERIFIED_URL' });
  });

  it('returns the verified primary resource when all supporting resources fail verification', async () => {
    verifyUrl.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mockedFetch.mockResolvedValueOnce(groqResponse(careerModelOutput));
    const POST = await careerHandler();
    const response = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      firstLearningResource: careerModelOutput.firstLearningResource,
      supportingResources: [],
    });
  });

  it('returns a structured provider failure when Groq credentials are rejected', async () => {
    mockedFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
    const POST = await careerHandler();
    const response = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'AI_AUTH_ERROR' });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { path: '/api/career/intelligence', handler: careerHandler, body: { profile: fixtureProfile } },
    { path: '/api/career/readiness', handler: readinessHandler, body: generateReadinessPayload },
  ])('returns a retry message for $path when Groq is the only provider and rate-limits a request', async ({ path, handler, body }) => {
    mockedFetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    const POST = await handler();
    const response = await POST(request(path, body));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      code: 'AI_RATE_LIMITED',
      error: 'Groq rate limit reached. Please retry in a few seconds.',
    });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('aborts a pending provider call when the generation time budget expires', async () => {
    vi.useFakeTimers();
    const deadline = vi.spyOn(AbortSignal, 'timeout').mockImplementationOnce((duration) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException('Fixture deadline', 'TimeoutError')), duration);
      return controller.signal;
    });
    let notifyProviderStarted!: () => void;
    const providerStarted = new Promise<void>((resolve) => { notifyProviderStarted = resolve; });
    mockedFetch.mockImplementationOnce(async (_url, options) => {
      notifyProviderStarted();
      return new Promise<Response>((_resolve, reject) => {
        options?.signal?.addEventListener(
          'abort', () => reject(new DOMException('Fixture aborted', 'AbortError')), { once: true },
        );
      });
    });

    const POST = await careerHandler();
    const pending = POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    await providerStarted;
    await vi.advanceTimersByTimeAsync(40_000);
    const response = await pending;
    expect(deadline).toHaveBeenCalledWith(38_000);
    expect(response.status).toBe(504);
    expect(await response.json()).toMatchObject({ code: 'AI_TIMEOUT' });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('generates and evaluates readiness through the actual route and service', async () => {
    const POST = await readinessHandler();
    mockedFetch.mockResolvedValueOnce(groqResponse(quizModelOutput));
    const generate = await POST(request('/api/career/readiness', generateReadinessPayload));
    expect(generate.status).toBe(200);
    expect(await generate.json()).toMatchObject({
      careerId: generateReadinessPayload.career.id,
      instructions: quizModelOutput.instructions,
      questions: quizModelOutput.questions,
      source: 'groq',
    });

    mockedFetch.mockResolvedValueOnce(groqResponse(evaluationModelOutput));
    const evaluate = await POST(request('/api/career/readiness', evaluateReadinessPayload));
    expect(evaluate.status).toBe(200);
    const result = await evaluate.json();
    expect(result).toMatchObject({
      readinessBand: 'Building Momentum',
      verifiedStrengths: evaluationModelOutput.verifiedStrengths,
      preparationActions: evaluationModelOutput.preparationActions,
    });
    expect(result.questionFeedback).toHaveLength(quizModelOutput.questions.length);
    expect(result.questionFeedback[0]).toMatchObject({
      questionId: quizModelOutput.questions[0].id,
      selectedOption: quizModelOutput.questions[0].options[0],
      isStrong: true,
    });
    expect(result.discoveryPlatforms.map((platform: { id: string }) => platform.id))
      .toEqual(['platform-linkedin', 'platform-wellfound', 'platform-internshala', 'platform-indeed']);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('declines readiness evaluation without an answer for every question', async () => {
    const POST = await readinessHandler();
    const answers = evaluateReadinessPayload.answers.map((answer, index) =>
      index === 0 ? { ...answer, questionId: 'unrelated-question' } : answer,
    );
    const response = await POST(request('/api/career/readiness', {
      ...evaluateReadinessPayload, answers,
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_ANSWERS' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('does not credit a submitted scenario if the model omitted its feedback', async () => {
    const POST = await readinessHandler();
    mockedFetch.mockResolvedValueOnce(groqResponse({
      ...evaluationModelOutput,
      questionFeedback: evaluationModelOutput.questionFeedback.map((entry, index) =>
        index === 0 ? { ...entry, questionId: 'unused-model-scenario' } : entry,
      ),
    }));
    const response = await POST(request('/api/career/readiness', evaluateReadinessPayload));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      questionFeedback: [
        expect.objectContaining({
          questionId: evaluateReadinessPayload.questions[0].id,
          isStrong: false,
        }),
        ...evaluateReadinessPayload.questions.slice(1).map((question) =>
          expect.objectContaining({ questionId: question.id, isStrong: true }),
        ),
      ],
    });
  });
});

describe('career API request boundaries', () => {
  it('rejects invalid profiles and unknown readiness actions before invoking AI', async () => {
    const POST = await careerHandler();
    const invalid = await POST(request('/api/career/intelligence', { profile: {} }));
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'INVALID_PROFILE' });

    const postReadiness = await readinessHandler();
    const unknown = await postReadiness(request('/api/career/readiness', { action: 'unknown' }));
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toMatchObject({ code: 'INVALID_READINESS_PAYLOAD' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('returns a stable malformed JSON error before invoking a provider', async () => {
    const POST = await careerHandler();
    const response = await POST(new Request(origin + '/api/career/intelligence', {
      method: 'POST',
      headers: jsonHeaders,
      body: '{"profile":',
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('rejects unsupported content types and invalid UTF-8 before JSON validation', async () => {
    const POST = await careerHandler();
    const unsupported = await POST(new Request(origin + '/api/career/intelligence', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ profile: fixtureProfile }),
    }));
    expect(unsupported.status).toBe(415);
    expect(await unsupported.json()).toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    const invalidEncoding = await POST(new Request(origin + '/api/career/intelligence', {
      method: 'POST',
      headers: jsonHeaders,
      body: new Uint8Array([0xc3, 0x28]),
    }));
    expect(invalidEncoding.status).toBe(400);
    expect(await invalidEncoding.json()).toMatchObject({ code: 'INVALID_JSON' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('rejects bodies over the declared limit and verifies the actual byte count without a length', async () => {
    const POST = await careerHandler();
    const path = '/api/career/intelligence';
    const headerOnly = await POST(new Request(origin + path, {
      method: 'POST',
      headers: { ...jsonHeaders, 'Content-Length': '50000' },
      body: '{}',
    }));
    const oversized = await POST(request(path, { note: 'é'.repeat(25_000) }));
    for (const response of [headerOnly, oversized]) {
      expect(response.status).toBe(413);
      expect(await response.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
    }
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('limits repeated calls across both career routes before dispatching a provider', async () => {
    const POST = await careerHandler();
    const postReadiness = await readinessHandler();
    for (let index = 0; index < 20; index++) {
      const response = await POST(request('/api/career/intelligence', {}));
      expect(response.status).toBe(400);
    }
    const denied = await postReadiness(request('/api/career/readiness', generateReadinessPayload));
    expect(denied.status).toBe(429);
    expect(Number(denied.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(await denied.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('matches preferredCareerTitle case-insensitively and rejects mismatched IDs or unsafe primary URLs', async () => {
    const POST = await careerHandler();
    mockedFetch.mockResolvedValueOnce(groqResponse({
      ...careerModelOutput,
      selectedCareerId: 'unrecognized-id',
    }));
    const byTitle = await POST(request('/api/career/intelligence', {
      profile: fixtureProfile,
      preferredCareerTitle: '  research analyst ',
    }));
    expect(byTitle.status).toBe(200);
    expect(await byTitle.json()).toMatchObject({ selectedCareerId: 'research-analyst' });

    mockedFetch.mockResolvedValueOnce(groqResponse({
      ...careerModelOutput,
      selectedCareerId: 'missing-career-id',
    }));
    const badCareer = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(badCareer.status).toBe(502);
    expect(await badCareer.json()).toMatchObject({ code: 'AI_INVALID_OUTPUT' });

    mockedFetch.mockResolvedValueOnce(groqResponse({
      ...careerModelOutput,
      firstLearningResource: {
        ...careerModelOutput.firstLearningResource,
        url: 'https://unknown-academy.org/python-course',
      },
    }));
    const ungroundedPrimary = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(ungroundedPrimary.status).toBe(502);
    expect(await ungroundedPrimary.json()).toMatchObject({ code: 'AI_UNVERIFIED_URL' });
  });

  it('rejects duplicate readiness question IDs before invoking AI', async () => {
    const postReadiness = await readinessHandler();
    const dupQuestions = evaluateReadinessPayload.questions.map((q, idx) =>
      idx === 1 ? { ...q, id: evaluateReadinessPayload.questions[0].id } : q,
    );
    const dupRes = await postReadiness(request('/api/career/readiness', {
      ...evaluateReadinessPayload,
      questions: dupQuestions,
    }));
    expect(dupRes.status).toBe(400);
    expect(await dupRes.json()).toMatchObject({ code: 'INVALID_ANSWERS' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('maps client-aborted AI requests to 499 REQUEST_ABORTED', async () => {
    const POST = await careerHandler();
    const abortController = new AbortController();
    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    mockedFetch.mockImplementationOnce((_url, init) => {
      notifyStarted();
      return new Promise<Response>((_resolve, reject) => {
        if (init?.signal?.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        init?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('Aborted', 'AbortError')),
          { once: true },
        );
      });
    });

    const abortedPromise = POST(new Request(new URL('/api/career/intelligence', origin), {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ profile: fixtureProfile }),
      signal: abortController.signal,
    }));
    await started;
    abortController.abort();
    const abortedRes = await abortedPromise;
    expect(abortedRes.status).toBe(499);
    expect(await abortedRes.json()).toMatchObject({ code: 'REQUEST_ABORTED' });
  });

  it('enforces concurrent AI generation limits and maps unexpected errors to 500', async () => {
    const POST = await careerHandler();
    const pending: Array<() => void> = [];
    mockedFetch.mockImplementation(() => new Promise((resolve) => {
      pending.push(() => resolve(groqResponse(careerModelOutput)));
    }));
    const inFlight = Array.from({ length: 8 }, () =>
      POST(request('/api/career/intelligence', { profile: fixtureProfile })),
    );
    await vi.waitFor(() => expect(pending).toHaveLength(8));

    const busy = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(busy.status).toBe(503);
    expect(await busy.json()).toMatchObject({ code: 'SERVER_BUSY' });

    pending.forEach((resolve) => resolve());
    const completed = await Promise.all(inFlight);
    expect(completed.every((res) => res.status === 200)).toBe(true);

    verifyUrl.mockRejectedValueOnce(new Error('Unexpected reachability failure'));
    mockedFetch.mockResolvedValueOnce(groqResponse(careerModelOutput));
    const internalErr = await POST(request('/api/career/intelligence', { profile: fixtureProfile }));
    expect(internalErr.status).toBe(500);
    expect(await internalErr.json()).toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});
