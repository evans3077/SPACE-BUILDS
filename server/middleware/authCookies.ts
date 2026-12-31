import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Order } from '../../src/types';
import { getClientIp } from '../httpSecurity';
import {
  generateCsrfToken,
  generateSessionToken,
  hashSessionToken,
  redactSensitiveValue,
  SESSION_TTL_SECONDS,
  verifyOrderTrackingToken,
  type SessionTokenPayload,
} from '../security';
import {
  appendAdminAuditLog,
  createSession,
  deleteSession,
  findSession,
  getOrderTrackingTokenHash,
} from '../store';

export interface AuthenticatedRequest extends Request {
  auth?: SessionTokenPayload;
  rawBody?: Buffer;
}

export function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

export const CUSTOMER_SESSION_COOKIE = 'sb_customer_session';
export const ADMIN_SESSION_COOKIE = 'sb_admin_session';
export const CSRF_COOKIE_NAME = 'sb_csrf';

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

export function getCookie(req: Request, name: string): string | undefined {
  const value = parseCookies(req)[name];
  return value ? value : undefined;
}

export function isSecureCookieContext(req: Request, isProduction: boolean): boolean {
  if (isProduction) return true;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function serializeCookie(opts: {
  name: string;
  value?: string;
  secure: boolean;
  httpOnly: boolean;
  maxAgeSeconds: number;
}): string {
  const parts = [
    `${opts.name}=${opts.value || ''}`,
    'Path=/',
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  parts.push(opts.value ? `Max-Age=${opts.maxAgeSeconds}` : 'Max-Age=0');
  return parts.join('; ');
}

export function appendSetCookie(res: Response, cookieHeader: string): void {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookieHeader);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieHeader]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieHeader]);
  }
}

export function setRoleSessionCookie(
  req: Request,
  res: Response,
  role: SessionTokenPayload['role'],
  token: string,
  isProduction: boolean
): void {
  const name = role === 'admin' ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: token, secure, httpOnly: true, maxAgeSeconds: SESSION_TTL_SECONDS })
  );
  if (!getCookie(req, CSRF_COOKIE_NAME)) {
    appendSetCookie(
      res,
      serializeCookie({
        name: CSRF_COOKIE_NAME,
        value: generateCsrfToken(),
        secure,
        httpOnly: false,
        maxAgeSeconds: SESSION_TTL_SECONDS,
      })
    );
  }
}

export function clearRoleSessionCookie(
  req: Request,
  res: Response,
  role: SessionTokenPayload['role'],
  isProduction: boolean
): void {
  const name = role === 'admin' ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: '', secure, httpOnly: true, maxAgeSeconds: 0 })
  );
}

export async function resolveSessionToken(raw: string | undefined): Promise<SessionTokenPayload | null> {
  if (!raw) return null;
  const tokenHash = hashSessionToken(raw);
  let record;
  try {
    record = await findSession(tokenHash);
  } catch {
    return null;
  }
  if (!record) return null;
  const expiresMs = new Date(record.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await deleteSession(tokenHash).catch(() => {});
    return null;
  }
  return {
    sub: record.sub,
    role: record.role,
    email: record.email,
    exp: Math.floor(expiresMs / 1000),
  };
}

// Strict role-cookie isolation: customer cookies never satisfy admin auth,
// and admin cookies never impersonate customer sessions.
export async function resolveCustomerSession(req: Request): Promise<SessionTokenPayload | null> {
  const cookieToken = getCookie(req, CUSTOMER_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== 'customer') return null;
  return resolved;
}

export async function resolveAdminSession(req: Request): Promise<SessionTokenPayload | null> {
  const cookieToken = getCookie(req, ADMIN_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== 'admin') return null;
  return resolved;
}

export async function issueSession(
  req: Request,
  res: Response,
  payload: { sub: string; role: SessionTokenPayload['role']; email: string },
  isProduction: boolean
): Promise<string> {
  const token = generateSessionToken();
  const now = Date.now();
  await createSession({
    tokenHash: hashSessionToken(token),
    sub: payload.sub,
    role: payload.role,
    email: payload.email,
    expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  setRoleSessionCookie(req, res, payload.role, token, isProduction);
  return token;
}

export async function requireCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveCustomerSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Customer authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

export async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveAdminSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

export function extractGuestTrackingToken(req: Request): string | undefined {
  const headerToken = req.headers['x-order-tracking-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) return headerToken.trim();
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.trim()) return queryToken.trim();
  const bodyToken = (req.body as { trackingToken?: unknown } | undefined)?.trackingToken;
  if (typeof bodyToken === 'string' && bodyToken.trim()) return bodyToken.trim();
  return undefined;
}

export async function verifyOrderAccess(
  req: Request,
  order: Order,
  options: { customerEmail?: string } = {}
): Promise<boolean> {
  const adminAuth = await resolveAdminSession(req);
  if (adminAuth) return true;

  const customerAuth = await resolveCustomerSession(req);
  if (
    customerAuth &&
    (order.customerId === customerAuth.sub ||
      order.customerEmail.toLowerCase() === customerAuth.email.toLowerCase())
  ) {
    return true;
  }

  const storedHash = await getOrderTrackingTokenHash(order.orderNumber);
  const candidateToken = extractGuestTrackingToken(req);
  if (storedHash) {
    return verifyOrderTrackingToken(candidateToken, storedHash);
  }

  // Legacy orders created before Phase 3 lack a tracking token hash; still
  // require matching verified email rather than exposing data by order number alone.
  const email = (options.customerEmail || '').trim().toLowerCase();
  return Boolean(email && order.customerEmail.toLowerCase() === email);
}

export async function logAdminAudit(
  req: AuthenticatedRequest,
  action: string,
  targetType: string,
  targetId: string | undefined,
  details: { before?: unknown; after?: unknown; metadata?: Record<string, unknown> } = {}
): Promise<void> {
  try {
    await appendAdminAuditLog({
      id: `aud-${crypto.randomBytes(6).toString('hex')}`,
      actorSub: req.auth?.sub || 'admin-owner',
      actorRole: req.auth?.role || 'admin',
      actorEmail: req.auth?.email || 'admin@spacebuilds',
      action,
      targetType,
      targetId,
      before: details.before !== undefined ? redactSensitiveValue(details.before) : undefined,
      after: details.after !== undefined ? redactSensitiveValue(details.after) : undefined,
      metadata: details.metadata
        ? (redactSensitiveValue(details.metadata) as Record<string, unknown>)
        : undefined,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[SpaceBuilds:audit] Failed to persist admin audit log:', err);
  }
}

export function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function resolveRequestBaseUrl(req: Request, configuredAppUrl: string): string {
  if (configuredAppUrl) return configuredAppUrl;
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}
