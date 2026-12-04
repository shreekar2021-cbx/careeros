export interface SecretFinding {
  file: string;
  line: number;
  rule: string;
}

export function isDisallowedDotenvPath(file: string): boolean;

export function scanLinesForSecrets(file: string, content: string): SecretFinding[];
