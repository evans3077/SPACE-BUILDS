import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/g, '').replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function buildOtpAuthUri(options: {
  secret: string;
  issuer: string;
  accountName: string;
}): string {
  const issuer = encodeURIComponent(options.issuer);
  const label = encodeURIComponent(`${options.issuer}:${options.accountName}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(options.secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(
  secret: string,
  timeMs: number = Date.now(),
  stepSeconds = 30
): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secret: string,
  candidate: string,
  options: { nowMs?: number; window?: number; stepSeconds?: number } = {}
): boolean {
  const clean = candidate.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;

  const nowMs = options.nowMs ?? Date.now();
  const windowSteps = options.window ?? 1;
  const stepSeconds = options.stepSeconds ?? 30;
  const candidateBuf = Buffer.from(clean, 'utf8');

  let matched = false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = generateTotpCode(secret, nowMs + delta * stepSeconds * 1000, stepSeconds);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === candidateBuf.length && crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function hashRecoveryCode(rawCode: string): string {
  const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function generateRecoveryCodes(count = 8): {
  plainCodes: string[];
  codeHashes: string[];
} {
  const plainCodes: string[] = [];
  const codeHashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
    plainCodes.push(formatted);
    codeHashes.push(hashRecoveryCode(formatted));
  }
  return { plainCodes, codeHashes };
}

export function verifyAndConsumeRecoveryCode(
  candidate: string,
  storedHashes: string[]
): { valid: boolean; remainingHashes: string[] } {
  const normalized = candidate.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 8) {
    return { valid: false, remainingHashes: storedHashes };
  }
  const candidateHash = Buffer.from(hashRecoveryCode(normalized), 'hex');
  let matchedIndex = -1;

  for (let i = 0; i < storedHashes.length; i += 1) {
    const storedBuf = Buffer.from(storedHashes[i], 'hex');
    if (storedBuf.length === candidateHash.length && crypto.timingSafeEqual(storedBuf, candidateHash)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return { valid: false, remainingHashes: storedHashes };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { valid: true, remainingHashes };
}

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function deriveEncryptionKey(keyMaterial?: string): Buffer {
  const trimmed = (keyMaterial || '').trim();
  if (!trimmed) return EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(`sb-totp:${trimmed}`, 'utf8').digest();
}

export function encryptTotpSecret(secret: string, keyMaterial?: string): string {
  const key = deriveEncryptionKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptTotpSecret(payload: string, keyMaterial?: string): string | null {
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveEncryptionKey(keyMaterial);
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
