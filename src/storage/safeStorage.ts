import type { ProfileMode } from '../types/studentProfile';
import { getPersonalStorageScope } from './accountScope';

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readStorageItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageItem(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStorageItem(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function parseStorageJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function parseEnumMember<T extends string>(
  value: unknown,
  validValues: ReadonlyArray<T>,
): T | null {
  if (typeof value !== 'string') return null;
  return validValues.find((candidate) => candidate === value) ?? null;
}

export function getModeScopeKey(mode: ProfileMode, profileId: string): string {
  return mode === 'demo' ? `demo.${profileId}` : getPersonalStorageScope();
}
