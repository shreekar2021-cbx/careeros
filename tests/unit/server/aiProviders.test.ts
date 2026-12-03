import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import {
  computeProfileFingerprint,
  invokeStructuredAi,
  resolveAiRuntimeConfig,
  resolveConfiguredAiProviders,
  sanitizeSchemaForStrictJson,
  serializePromptData,
  stripJsonFence,
} from '../../../server/careerAiService.js';
import { fixtureProfile, groqResponse } from '../../fixtures/serverFixtures.js';

const { geminiCreate } = vi.hoisted(() => ({
  geminiCreate: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    interactions = { create: geminiCreate };
  },
}));

const providerEnvKeys = ['AI_PROVIDER', 'AI_MODEL', 'GROQ_MODEL', 'GEMINI_MODEL', 'GROQ_API_KEY', 'GEMINI_API_KEY'];
const options = {
  schemaName: 'careeros_structured_fixture',
  systemInstruction: 'Return a short structured result.',
  userPrompt: 'Describe a practice activity.',
  zodSchema: z.object({ activity: z.string().min(3) }),
};
const validOutput = { activity: 'Practice data analysis' };
const mockedFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('VERCEL', '1');
  for (const key of providerEnvKeys) vi.stubEnv(key, '');
  vi.stubGlobal('fetch', mockedFetch);
  mockedFetch.mockReset();
  geminiCreate.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AI provider configuration', () => {
  it('has no enabled provider without provider credentials', async () => {
    expect(resolveConfiguredAiProviders()).toEqual([]);
    expect(resolveAiRuntimeConfig()).toMatchObject({ provider: null, apiKey: null });
    await expect(invokeStructuredAi(options)).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('prefers Groq in auto mode and uses provider-specific model overrides', () => {
    vi.stubEnv('AI_PROVIDER', '  AUTO ');
    vi.stubEnv('AI_MODEL', 'generic-model');
    vi.stubEnv('GROQ_MODEL', 'groq-fixture-model');
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    vi.stubEnv('GEMINI_MODEL', 'gemini-fixture-model');

    expect(resolveConfiguredAiProviders().map(({ provider, model }) => ({ provider, model })))
      .toEqual([
        { provider: 'groq', model: 'groq-fixture-model' },
        { provider: 'gemini', model: 'gemini-fixture-model' },
      ]);
  });

  it('honors Gemini preference and uses the generic model for that provider', () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('AI_MODEL', 'gemini-fixture-model');
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    expect(resolveConfiguredAiProviders().map(({ provider, model }) => ({ provider, model })))
      .toEqual([
        { provider: 'gemini', model: 'gemini-fixture-model' },
        { provider: 'groq', model: 'openai/gpt-oss-120b' },
      ]);
  });

  it('recognizes a Groq-format key entered in the Gemini configuration field', () => {
    vi.stubEnv('GEMINI_API_KEY', 'gsk_fixture_only');
    expect(resolveConfiguredAiProviders().map(({ provider }) => provider)).toEqual(['groq']);
  });
});

describe('structured model responses', () => {
  it('removes a fenced JSON wrapper and preserves plain JSON', () => {
    const json = JSON.stringify(validOutput);
    expect(stripJsonFence('  ```JSON\n' + json + '\n``` ')).toBe(json);
    expect(stripJsonFence(' ' + json)).toBe(json);
  });

  it('keeps bracketed student interests inside their JSON data field', () => {
    const subject = { interests: ['Digital <design> & data'] };
    const serialized = serializePromptData(subject);
    expect(serialized).not.toContain('<design>');
    expect(JSON.parse(serialized)).toEqual(subject);
  });

  it('converts literal constraints and nested arrays to Groq-compatible schema', () => {
    const raw = z.toJSONSchema(z.object({
      meta: z.object({ version: z.literal(1) }),
      items: z.array(z.string().min(3)).min(1),
    }));
    expect(sanitizeSchemaForStrictJson(raw)).toEqual({
      type: 'object',
      properties: {
        meta: {
          type: 'object',
          properties: { version: { type: 'number', enum: [1] } },
          required: ['version'],
          additionalProperties: false,
        },
        items: { type: 'array', items: { type: 'string' } },
      },
      required: ['meta', 'items'],
      additionalProperties: false,
    });
    expect(raw).toHaveProperty('$schema');
  });

  it('uses strict structured Groq output when the result validates', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    mockedFetch.mockResolvedValueOnce(groqResponse(validOutput));

    const result = await invokeStructuredAi(options);
    expect(result).toMatchObject({ data: validOutput, provider: 'groq', model: 'openai/gpt-oss-120b' });
    const [[url, request]] = mockedFetch.mock.calls;
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(JSON.parse(String(request?.body)).response_format).toMatchObject({
      type: 'json_schema',
      json_schema: { strict: true, name: options.schemaName },
    });
  });

  it('retries an invalid Groq result using JSON-object mode and validates the second result', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    mockedFetch
      .mockResolvedValueOnce(groqResponse({ activity: 42 }))
      .mockResolvedValueOnce(groqResponse(validOutput));

    await expect(invokeStructuredAi(options)).resolves.toMatchObject({ data: validOutput });
    expect(mockedFetch.mock.calls.map(([, request]) => JSON.parse(String(request?.body)).response_format.type))
      .toEqual(['json_schema', 'json_object']);
  });

  it('falls back to Gemini when Groq is rate limited and retains search grounding', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    mockedFetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    geminiCreate.mockResolvedValueOnce({
      output_text: JSON.stringify(validOutput),
      steps: [
        { type: 'google_search_result', result: [{ url: ' https://courses.university.edu/course ' }] },
        { type: 'other_step', result: [{ url: 'https://other.university.edu/course' }] },
      ],
    });

    const result = await invokeStructuredAi({ ...options, useGoogleSearch: true });
    expect(result.provider).toBe('gemini');
    expect(result.groundedUrls).toEqual(new Set(['https://courses.university.edu/course']));
    expect(geminiCreate).toHaveBeenCalledWith(
      expect.objectContaining({ tools: [{ type: 'google_search' }], store: false }),
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to Groq when the preferred Gemini credentials are rejected', async () => {
    vi.stubEnv('AI_PROVIDER', 'gemini');
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    geminiCreate.mockRejectedValueOnce(Object.assign(new Error('Fixture unauthorized'), { status: 401 }));
    mockedFetch.mockResolvedValueOnce(groqResponse(validOutput));

    await expect(invokeStructuredAi(options)).resolves.toMatchObject({
      data: validOutput,
      provider: 'groq',
    });
    expect(geminiCreate).toHaveBeenCalledTimes(1);
  });

  it('tries an alternate Gemini model when the configured model fails', async () => {
    vi.stubEnv('GEMINI_MODEL', 'fixture-gemini');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    geminiCreate.mockRejectedValueOnce(new Error('Model unavailable')).mockResolvedValueOnce({
      output_text: JSON.stringify(validOutput),
    });
    const result = await invokeStructuredAi(options);
    expect(result.provider).toBe('gemini');
    expect(result.model).not.toBe('fixture-gemini');
    expect(geminiCreate).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed model text after bounded retry attempts', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    mockedFetch.mockImplementation(async () => Response.json({
      choices: [{ message: { content: '{"unfinished":' } }],
    }));

    await expect(invokeStructuredAi(options)).rejects.toMatchObject({
      code: 'AI_GENERATION_FAILED', statusCode: 502,
    });
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('stops rather than forwarding a cancelled request to the fallback provider', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    const controller = new AbortController();
    mockedFetch.mockImplementationOnce(async () => {
      controller.abort();
      throw new DOMException('Cancelled', 'AbortError');
    });

    await expect(invokeStructuredAi({ ...options, abortSignal: controller.signal }))
      .rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it('rejects Groq auth errors without retrying JSON-object mode and surfaces empty responses', async () => {
    vi.stubEnv('GROQ_API_KEY', 'groq-fixture');
    mockedFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));

    await expect(invokeStructuredAi(options)).rejects.toMatchObject({
      code: 'AI_AUTH_ERROR',
      statusCode: 503,
    });
    expect(mockedFetch).toHaveBeenCalledTimes(1);

    mockedFetch.mockResolvedValue(Response.json({ choices: [{ message: { content: '' } }] }));
    await expect(invokeStructuredAi(options)).rejects.toMatchObject({
      code: 'AI_EMPTY_RESPONSE',
      statusCode: 502,
    });
  });

  it('classifies Gemini free-tier billing 403 errors cleanly without falling through models', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    geminiCreate.mockRejectedValueOnce(
      Object.assign(new Error('Free tier is not available in your region.'), { statusCode: 403 }),
    );

    await expect(invokeStructuredAi(options)).rejects.toMatchObject({
      code: 'AI_BILLING_REQUIRED',
      statusCode: 503,
    });
    expect(geminiCreate).toHaveBeenCalledTimes(1);
  });

  it('rejects empty Gemini candidate outputs across all fallback models', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
    geminiCreate.mockResolvedValue({ output_text: '' });

    await expect(invokeStructuredAi(options)).rejects.toMatchObject({
      code: 'AI_GENERATION_FAILED',
      statusCode: 502,
    });
    expect(geminiCreate).toHaveBeenCalledTimes(3);
  });

  it('leaves primitive schema nodes untouched during strict JSON sanitization', () => {
    expect(sanitizeSchemaForStrictJson(null)).toBeNull();
    expect(sanitizeSchemaForStrictJson('string')).toBe('string');
  });
});

describe('profile fingerprint', () => {
  it('tracks decisions that change personalized guidance and ignores unrelated identity metadata', () => {
    const before = computeProfileFingerprint(fixtureProfile);
    expect(computeProfileFingerprint({ ...fixtureProfile, id: 'different-profile', updatedAt: '' }))
      .toBe(before);
    expect(computeProfileFingerprint({ ...fixtureProfile, learningTime: 'weekends_only' }))
      .not.toBe(before);
    expect(computeProfileFingerprint({
      ...fixtureProfile,
      interests: { selected: ['Public Health'], custom: [] },
    })).not.toBe(before);
  });
});
