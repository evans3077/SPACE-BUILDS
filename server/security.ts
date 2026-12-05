import crypto from 'node:crypto';
import type { BrandColorScheme } from '../src/types';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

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
  role: 'customer' | 'admin';
  email: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionTokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function isValidHex(hex: string): boolean {
  return HEX_REGEX.test(hex.trim());
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function pickAccessibleForeground(bgHex: string): string {
  const lum = relativeLuminance(bgHex);
  const whiteContrast = (1.0 + 0.05) / (lum + 0.05);
  const darkContrast = (lum + 0.05) / (0.015 + 0.05);
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#0F172A';
}

export function buildValidatedColorScheme(input: {
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
}): BrandColorScheme {
  const primaryHex = isValidHex(input.primaryHex) ? input.primaryHex.trim().toUpperCase() : '#0284C7';
  const accentHex = isValidHex(input.accentHex) ? input.accentHex.trim().toUpperCase() : '#0EA5E9';
  const surfaceTintHex = isValidHex(input.surfaceTintHex) ? input.surfaceTintHex.trim().toUpperCase() : '#F0F9FF';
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
        error: `${label} must be a valid 6-digit hex code (for example #0284C7).`,
      };
    }
  }
  return { valid: true };
}

export function signPasswordResetToken(email: string, ttlSeconds = 900): string {
  const payload = {
    purpose: 'password_reset',
    email: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPasswordResetToken(token: string | undefined, expectedEmail: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      purpose?: string;
      email?: string;
      exp?: number;
    };
    if (parsed.purpose !== 'password_reset') return false;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return false;
    return parsed.email === expectedEmail.trim().toLowerCase();
  } catch {
    return false;
  }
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
