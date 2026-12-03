import { GoogleGenAI } from '@google/genai';
import * as z from 'zod';
import {
  isPlainObject,
  sanitizeSchemaForStrictJson,
  serializePromptData,
  stripJsonFence,
} from './aiJsonUtils.js';
import { loadLocalEnvFile } from './env.js';

export { sanitizeSchemaForStrictJson, serializePromptData, stripJsonFence };

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODELS = ['gemini-4-carbon', 'gemini-4-neon'] as const;

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TEMPERATURE = 0.2;
const GROQ_MAX_COMPLETION_TOKENS = 8192;
const GROQ_REASONING_EFFORT = 'low';
const GEMINI_REQUEST_TIMEOUT_MS = 35_000;

export class AiServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'AiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type ActiveAiProvider = 'groq' | 'gemini';

export interface AiRuntimeConfig {
  provider: ActiveAiProvider | null;
  apiKey: string | null;
  model: string;
}

export interface ConfiguredAiProvider {
  provider: ActiveAiProvider;
  apiKey: string;
  model: string;
}

export interface StructuredAiOptions<T> {
  schemaName: string;
  systemInstruction: string;
  userPrompt: string;
  zodSchema: z.ZodType<T>;
  abortSignal?: AbortSignal;
  useGoogleSearch?: boolean;
}

export interface StructuredAiResult<T> {
  data: T;
  provider: ActiveAiProvider;
  model: string;
  groundedUrls: Set<string>;
}

function readProviderCredentials(): { groqKey: string; geminiKey: string } {
  const rawGroqKey = process.env.GROQ_API_KEY?.trim() || '';
  const rawGeminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  // Support pasting a Groq gsk_ key into either GROQ_API_KEY or GEMINI_API_KEY cleanly.
  const groqKey = rawGroqKey || (rawGeminiKey.startsWith('gsk_') ? rawGeminiKey : '');
  const geminiKey = rawGeminiKey.startsWith('gsk_') ? '' : rawGeminiKey;
  return { groqKey, geminiKey };
}

function resolveProviderModels(explicitProvider: string | undefined): {
  groqModel: string;
  geminiModel: string;
} {
  const explicitModel = process.env.AI_MODEL?.trim() || '';
  const groqModel =
    process.env.GROQ_MODEL?.trim() ||
    (explicitProvider !== 'gemini' ? explicitModel : '') ||
    DEFAULT_GROQ_MODEL;
  const geminiModel =
    process.env.GEMINI_MODEL?.trim() ||
    (explicitProvider === 'gemini' ? explicitModel : '') ||
    DEFAULT_GEMINI_MODEL;
  return { groqModel, geminiModel };
}

export function resolveConfiguredAiProviders(): ConfiguredAiProvider[] {
  loadLocalEnvFile();
  const explicitProvider = process.env.AI_PROVIDER?.trim().toLowerCase();
  const { groqKey, geminiKey } = readProviderCredentials();
  const { groqModel, geminiModel } = resolveProviderModels(explicitProvider);

  const candidates: ConfiguredAiProvider[] = [];
  const groqConfig: ConfiguredAiProvider | null = groqKey
    ? { provider: 'groq', apiKey: groqKey, model: groqModel }
    : null;
  const geminiConfig: ConfiguredAiProvider | null = geminiKey
    ? { provider: 'gemini', apiKey: geminiKey, model: geminiModel }
    : null;

  const ordered = explicitProvider === 'gemini'
    ? [geminiConfig, groqConfig]
    : [groqConfig, geminiConfig];

  for (const entry of ordered) {
    if (entry) candidates.push(entry);
  }
  return candidates;
}

export function resolveAiRuntimeConfig(): AiRuntimeConfig {
  const providers = resolveConfiguredAiProviders();
  return providers[0] ?? { provider: null, apiKey: null, model: DEFAULT_GROQ_MODEL };
}

function extractGroundedUrls(steps: unknown): Set<string> {
  const urls = new Set<string>();
  if (!Array.isArray(steps)) return urls;

  for (const step of steps) {
    if (!isPlainObject(step) || step.type !== 'google_search_result' || !Array.isArray(step.result)) {
      continue;
    }
    for (const item of step.result) {
      if (isPlainObject(item) && typeof item.url === 'string') {
        urls.add(item.url.trim());
      }
    }
  }
  return urls;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new AiServiceError('Request cancelled.', 499, 'REQUEST_ABORTED');
  }
}

function extractGroqContent(body: unknown): string | null {
  if (!isPlainObject(body) || !Array.isArray(body.choices)) return null;
  const firstChoice = body.choices[0];
  if (!isPlainObject(firstChoice) || !isPlainObject(firstChoice.message)) return null;
  return typeof firstChoice.message.content === 'string' ? firstChoice.message.content : null;
}

function extractHttpStatus(err: unknown): number | undefined {
  if (!isPlainObject(err)) return undefined;
  if (typeof err.status === 'number') return err.status;
  if (typeof err.statusCode === 'number') return err.statusCode;
  return undefined;
}

async function parseGroqResponseText(response: Response): Promise<string> {
  if (response.status === 401) {
    throw new AiServiceError('The configured Groq API key was rejected by Groq.', 503, 'AI_AUTH_ERROR');
  }
  if (response.status === 429) {
    throw new AiServiceError('Groq rate limit reached. Please retry in a few seconds.', 429, 'AI_RATE_LIMITED');
  }
  if (!response.ok) {
    throw new AiServiceError('Groq could not generate a response. Please retry shortly.', 502, 'AI_GENERATION_FAILED');
  }

  const body: unknown = await response.json().catch(() => null);
  const rawText = extractGroqContent(body);
  if (!rawText) {
    throw new AiServiceError('Groq returned an empty response.', 502, 'AI_EMPTY_RESPONSE');
  }
  return rawText;
}

function isNonRetriableGroqError(error: unknown): boolean {
  return (
    error instanceof AiServiceError &&
    (error.statusCode === 503 || error.statusCode === 429 || error.statusCode === 499)
  );
}

async function invokeGroqProvider<T>(
  config: ConfiguredAiProvider,
  options: StructuredAiOptions<T>,
  rawSchema: unknown,
): Promise<StructuredAiResult<T>> {
  const strictSchema = sanitizeSchemaForStrictJson(rawSchema);
  const attempts = [
    {
      label: 'strict_json_schema',
      systemContent: options.systemInstruction,
      responseFormat: {
        type: 'json_schema',
        json_schema: { name: options.schemaName, strict: true, schema: strictSchema },
      },
    },
    {
      label: 'json_object_fallback',
      systemContent: `${options.systemInstruction}\n\nRespond with a single valid JSON object matching this JSON Schema:\n${JSON.stringify(strictSchema)}`,
      responseFormat: { type: 'json_object' },
    },
  ];

  let lastError: unknown = null;
  for (let idx = 0; idx < attempts.length; idx++) {
    throwIfAborted(options.abortSignal);
    const attempt = attempts[idx];
    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        signal: options.abortSignal,
        body: JSON.stringify({
          model: config.model,
          temperature: GROQ_TEMPERATURE,
          max_completion_tokens: GROQ_MAX_COMPLETION_TOKENS,
          reasoning_effort: GROQ_REASONING_EFFORT,
          messages: [
            { role: 'system', content: attempt.systemContent },
            { role: 'user', content: options.userPrompt },
          ],
          response_format: attempt.responseFormat,
        }),
      });

      const rawText = await parseGroqResponseText(response);
      const parsedJson: unknown = JSON.parse(stripJsonFence(rawText));
      return {
        data: options.zodSchema.parse(parsedJson),
        provider: 'groq',
        model: config.model,
        groundedUrls: new Set<string>(),
      };
    } catch (error) {
      lastError = error;
      if (isNonRetriableGroqError(error)) throw error;
      if (idx + 1 < attempts.length) {
        console.warn(`[CareerOS Groq] ${attempt.label} failed, retrying with ${attempts[idx + 1].label}.`);
      }
    }
  }

  throw lastError ?? new Error('All Groq completion attempts failed.');
}

function classifyGeminiError(err: unknown): AiServiceError | null {
  const status = extractHttpStatus(err);
  if (status === 401) {
    return new AiServiceError(
      'The configured Gemini API key was rejected by the upstream service.',
      503,
      'AI_AUTH_ERROR',
    );
  }
  const message = err instanceof Error ? err.message.toLowerCase() : '';
  if (status === 403 && message.includes('free tier is not available')) {
    return new AiServiceError(
      'The configured Gemini API key project requires billing to be enabled in Google AI Studio.',
      503,
      'AI_BILLING_REQUIRED',
    );
  }
  return null;
}

async function invokeGeminiProvider<T>(
  config: ConfiguredAiProvider,
  options: StructuredAiOptions<T>,
  rawSchema: unknown,
): Promise<StructuredAiResult<T>> {
  const client = new GoogleGenAI({ apiKey: config.apiKey });
  const candidateModels = Array.from(new Set([config.model, ...GEMINI_FALLBACK_MODELS]));

  let lastError: unknown = null;
  for (const model of candidateModels) {
    throwIfAborted(options.abortSignal);
    try {
      const interaction = await client.interactions.create(
        {
          model,
          system_instruction: options.systemInstruction,
          input: options.userPrompt,
          ...(options.useGoogleSearch ? { tools: [{ type: 'google_search' }] } : {}),
          response_format: { type: 'text', mime_type: 'application/json', schema: rawSchema },
          store: false,
        },
        { signal: options.abortSignal, timeout: GEMINI_REQUEST_TIMEOUT_MS },
      );

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error(`Empty response text from model ${model}.`);
      }

      const groundedUrls = extractGroundedUrls(interaction.steps);
      const parsedJson: unknown = JSON.parse(stripJsonFence(rawText));
      return {
        data: options.zodSchema.parse(parsedJson),
        provider: 'gemini',
        model,
        groundedUrls,
      };
    } catch (err) {
      lastError = err;
      const fatal = classifyGeminiError(err);
      if (fatal) throw fatal;
    }
  }

  throw lastError ?? new Error('All candidate Gemini models failed.');
}

export async function invokeStructuredAi<T>(
  options: StructuredAiOptions<T>,
): Promise<StructuredAiResult<T>> {
  const providers = resolveConfiguredAiProviders();
  if (providers.length === 0) {
    throw new AiServiceError(
      'No AI API key (GROQ_API_KEY or GEMINI_API_KEY) is configured on this server.',
      503,
      'AI_NOT_CONFIGURED',
    );
  }

  const rawSchema = z.toJSONSchema(options.zodSchema);
  let lastError: unknown = null;

  for (let index = 0; index < providers.length; index++) {
    const config = providers[index];
    throwIfAborted(options.abortSignal);

    try {
      return config.provider === 'groq'
        ? await invokeGroqProvider(config, options, rawSchema)
        : await invokeGeminiProvider(config, options, rawSchema);
    } catch (error) {
      lastError = error;
      throwIfAborted(options.abortSignal);
      if (index + 1 < providers.length) {
        console.warn(
          `[CareerOS AI Fallback] Primary provider "${config.provider}" failed, falling back to "${providers[index + 1].provider}".`,
        );
      }
    }
  }

  if (lastError instanceof AiServiceError) throw lastError;

  console.error('[CareerOS AI Error] No configured provider returned valid structured output.');
  throw new AiServiceError(
    'Unable to generate live AI response right now. Please retry shortly.',
    502,
    'AI_GENERATION_FAILED',
  );
}
