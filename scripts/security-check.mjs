import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BINARY_OR_LOCK_EXTENSIONS = new Set([
  '.woff',
  '.woff2',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ico',
]);

const SKIP_EXACT_FILES = new Set(['package-lock.json']);

export function isDisallowedDotenvPath(file) {
  const normalized = file.replace(/\\/g, '/');
  const fileName = normalized.split('/').pop() ?? normalized;
  return /^\.env(?:\..+)?$/i.test(fileName) && fileName !== '.env.example';
}

const SECRET_RULES = [
  {
    name: 'Tracked dotenv file',
    testPath: isDisallowedDotenvPath,
    pattern: null,
  },
  {
    name: 'Private key material',
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  {
    name: 'Groq API key literal',
    pattern: /gsk_[A-Za-z0-9]{20,}/,
  },
  {
    name: 'Google AI API key literal',
    pattern: /AIza[0-9A-Za-z\-_]{30,}/,
  },
  {
    name: 'AWS access key ID',
    pattern: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'GitHub token literal',
    pattern: /\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  },
  {
    name: 'Stripe live key literal',
    pattern: /\bsk_live_[A-Za-z0-9]{16,}\b/,
  },
  {
    name: 'Database connection string with non-fixture credentials',
    pattern:
      /postgres(?:ql)?:\/\/[^:\s"']+:[^@\s"']+@(?!localhost\b|127\.0\.0\.1\b|[\w.-]*\.(?:invalid|example|test)\b)[\w.-]+/,
  },
];

function listTrackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter(Boolean);
}

function hasBinaryExtension(filePath) {
  const dot = filePath.lastIndexOf('.');
  return dot !== -1 && BINARY_OR_LOCK_EXTENSIONS.has(filePath.slice(dot).toLowerCase());
}

export function scanLinesForSecrets(file, content) {
  const findings = [];
  for (const rule of SECRET_RULES) {
    if (rule.testPath && rule.testPath(file)) {
      findings.push({ file, line: 1, rule: rule.name });
    }
  }

  if (SKIP_EXACT_FILES.has(file) || hasBinaryExtension(file)) {
    return findings;
  }

  const lines = content.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    for (const rule of SECRET_RULES) {
      if (rule.pattern && rule.pattern.test(lineText)) {
        findings.push({ file, line: idx + 1, rule: rule.name });
      }
    }
  }
  return findings;
}

function scanRepository() {
  const trackedFiles = listTrackedFiles();
  const findings = [];

  for (const file of trackedFiles) {
    const isContentSkipped = SKIP_EXACT_FILES.has(file) || hasBinaryExtension(file);
    const content = isContentSkipped ? '' : readFileSync(file, 'utf8');
    findings.push(...scanLinesForSecrets(file, content));
  }

  return { scannedCount: trackedFiles.length, findings };
}

const isEntryScript =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryScript) {
  const { scannedCount, findings } = scanRepository();

  if (findings.length > 0) {
    console.error(`Secret scan failed with ${findings.length} finding(s):`);
    for (const finding of findings) {
      console.error(`- ${finding.file}:${finding.line} (${finding.rule})`);
    }
    process.exitCode = 1;
  } else {
    console.log(`Secret scan passed across ${scannedCount} tracked files (0 findings).`);
  }
}
