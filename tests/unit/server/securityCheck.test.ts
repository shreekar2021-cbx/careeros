import { describe, expect, it } from 'vitest';
import { isDisallowedDotenvPath, scanLinesForSecrets } from '../../../scripts/security-check.mjs';

describe('repository security check script', () => {
  it('flags root and nested dotenv files while exempting .env.example', () => {
    expect(isDisallowedDotenvPath('.env')).toBe(true);
    expect(isDisallowedDotenvPath('.env.local')).toBe(true);
    expect(isDisallowedDotenvPath('server/.env.production')).toBe(true);
    expect(isDisallowedDotenvPath('nested/deep/.env')).toBe(true);
    expect(isDisallowedDotenvPath('.env.example')).toBe(false);
    expect(isDisallowedDotenvPath('docs/.env.example')).toBe(false);
  });

  it('detects secret patterns in nested files and skips clean files', () => {
    const fakeKey = ['gsk', 'A'.repeat(24)].join('_');
    expect(scanLinesForSecrets('server/.env.production', 'PORT=8080\n')).toEqual([
      { file: 'server/.env.production', line: 1, rule: 'Tracked dotenv file' },
    ]);
    expect(scanLinesForSecrets('server/config.ts', `const k = "${fakeKey}";`)).toEqual([
      { file: 'server/config.ts', line: 1, rule: 'Groq API key literal' },
    ]);
    expect(scanLinesForSecrets('.env.example', 'GROQ_API_KEY=\n')).toEqual([]);
  });
});
