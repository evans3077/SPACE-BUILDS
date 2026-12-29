import crypto from 'node:crypto';
import type { BrandColorScheme } from '../src/types';
import {
  evaluateContrast,
  normalizeHex,
  pickContrastForeground,
} from '../src/theme/contrast';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export interface SessionTokenPayload {
  sub: string;
  role: 'customer' | 'admin' | 'admin_demo';
  email: string;
  exp: number;
}

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function isValidHex(hex: string): boolean {
  return HEX_REGEX.test(hex.trim());
}

export function pickAccessibleForeground(bgHex: string): string {
  return pickContrastForeground(bgHex);
}

export function buildValidatedColorScheme(input: {
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
}): BrandColorScheme {
  const primaryHex = normalizeHex(input.primaryHex, '#0369A1');
  const accentHex = normalizeHex(input.accentHex, '#0EA5E9');
  const surfaceTintHex = normalizeHex(input.surfaceTintHex, '#F0F9FF');
  return {
    primaryHex,
    accentHex,
    surfaceTintHex,
    onPrimaryHex: pickAccessibleForeground(primaryHex),
    onAccentHex: pickAccessibleForeground(accentHex),
  };
}

export function validateBrandColorInputs(input: {
  primaryHex?: string;
  accentHex?: string;
  surfaceTintHex?: string;
}): { valid: true } | { valid: false; error: string } {
  const checks: Array<[string, string | undefined]> = [
    ['Primary CTA hex', input.primaryHex],
    ['Accent hex', input.accentHex],
    ['Surface tint hex', input.surfaceTintHex],
  ];
  for (const [label, value] of checks) {
    if (value !== undefined && !isValidHex(value)) {
      return {
        valid: false,
        error: `${label} must be a valid 6-digit hex code (for example #0369A1).`,
      };
    }
  }
  const scheme = buildValidatedColorScheme({
    primaryHex: input.primaryHex || '#0369A1',
    accentHex: input.accentHex || '#0EA5E9',
    surfaceTintHex: input.surfaceTintHex || '#F0F9FF',
  });
  const primaryEval = evaluateContrast(scheme.onPrimaryHex, scheme.primaryHex);
  const accentEval = evaluateContrast(scheme.onAccentHex, scheme.accentHex);
  if (!primaryEval.meetsAA || !accentEval.meetsAA) {
    return {
      valid: false,
      error: 'Selected brand hex colors failed minimum 4.5:1 WCAG AA foreground contrast validation.',
    };
  }
  return { valid: true };
}

export function generatePasswordResetToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashPasswordResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

export function verifyPasswordResetHash(rawToken: string | undefined, storedHashHex: string): boolean {
  if (!rawToken || !storedHashHex) return false;
  const candidateHex = hashPasswordResetToken(rawToken);
  const a = Buffer.from(candidateHex, 'hex');
  const b = Buffer.from(storedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeExternalUrl(rawUrl: string, platform: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }
  const cleanHandle = trimmed.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!cleanHandle) return '';
  const platformBases: Record<string, string> = {
    tiktok: `https://www.tiktok.com/@${cleanHandle}`,
    instagram: `https://www.instagram.com/${cleanHandle}`,
    facebook: `https://www.facebook.com/${cleanHandle}`,
    youtube: `https://www.youtube.com/@${cleanHandle}`,
    x: `https://x.com/${cleanHandle}`,
    linkedin: `https://www.linkedin.com/company/${cleanHandle}`,
  };
  return platformBases[platform] || '';
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateOrderTrackingToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashOrderTrackingToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

export function verifyOrderTrackingToken(
  rawToken: string | undefined,
  storedHashHex: string | undefined
): boolean {
  if (!rawToken || !storedHashHex) return false;
  const candidateHex = hashOrderTrackingToken(rawToken);
  if (candidateHex.length !== storedHashHex.length) return false;
  const a = Buffer.from(candidateHex, 'hex');
  const b = Buffer.from(storedHashHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|secret|token|hash|authorization|cookie|apiKey|api_key|recoveryCode)/i;

export function redactSensitiveValue(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}
