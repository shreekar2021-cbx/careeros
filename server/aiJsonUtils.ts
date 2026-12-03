export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function serializePromptData(value: object): string {
  return JSON.stringify(value, null, 2)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e');
}

export function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export function sanitizeSchemaForStrictJson(node: unknown): unknown {
  if (!isPlainObject(node)) return node;

  const copy: Record<string, unknown> = { ...node };
  delete copy.$schema;
  // Groq strict json_schema rejects completions on minor length/count deviations.
  delete copy.minLength;
  delete copy.maxLength;
  delete copy.minItems;
  delete copy.maxItems;
  delete copy.minimum;
  delete copy.maximum;
  if ('const' in copy) {
    copy.enum = [copy.const];
    delete copy.const;
  }

  if (copy.type === 'object' && isPlainObject(copy.properties)) {
    const sanitizedProps: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(copy.properties)) {
      sanitizedProps[key] = sanitizeSchemaForStrictJson(val);
    }
    copy.properties = sanitizedProps;
    copy.additionalProperties = false;
    copy.required = Object.keys(sanitizedProps);
  }

  if (copy.items) {
    copy.items = sanitizeSchemaForStrictJson(copy.items);
  }

  return copy;
}
