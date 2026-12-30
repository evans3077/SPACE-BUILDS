import crypto from 'node:crypto';
import sharp from 'sharp';
import type { MediaAssetBinaryRecord, MediaAssetRecord } from '../src/types';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION = 1600;
export const THUMB_IMAGE_DIMENSION = 400;
export const MAX_SOURCE_PIXELS = 40_000_000;

export type DetectedImageFormat = 'png' | 'jpeg' | 'webp' | 'gif';

export function detectImageMagicBytes(buffer: Buffer): DetectedImageFormat | null {
  if (!buffer || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return 'gif';
  }

  return null;
}

export function sanitizeImageFilename(rawName: string): string {
  const base = String(rawName || 'product-image')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || 'product-image';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || 'product-image';
}

export function sanitizeSafeMediaUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export class MediaValidationError extends Error {
  public readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'MediaValidationError';
    this.status = status;
  }
}

export function stripMediaBinary(record: MediaAssetBinaryRecord): MediaAssetRecord {
  return {
    id: record.id,
    url: record.url,
    thumbUrl: record.thumbUrl,
    originalName: record.originalName,
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    sizeBytes: record.sizeBytes,
    altText: record.altText,
    createdAt: record.createdAt,
  };
}

export async function processUploadedImage(params: {
  base64Data: string;
  originalName: string;
  altText?: string;
}): Promise<MediaAssetBinaryRecord> {
  const rawInput = String(params.base64Data || '').trim();
  if (!rawInput) {
    throw new MediaValidationError('Image file data is required.');
  }

  // Strip optional data URL prefix, rejecting SVG or non-image declared types immediately
  let cleanBase64 = rawInput;
  const dataUrlMatch = rawInput.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    const declaredMime = dataUrlMatch[1].toLowerCase().trim();
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(declaredMime)) {
      throw new MediaValidationError(
        `Unsupported image format "${declaredMime}". Upload PNG, JPEG, WebP, or GIF.`
      );
    }
    cleanBase64 = dataUrlMatch[2];
  }

  let rawBuffer: Buffer;
  try {
    rawBuffer = Buffer.from(cleanBase64, 'base64');
  } catch {
    throw new MediaValidationError('Invalid base64 image payload.');
  }

  if (rawBuffer.length === 0) {
    throw new MediaValidationError('Uploaded image is empty.');
  }
  if (rawBuffer.length > MAX_UPLOAD_BYTES) {
    throw new MediaValidationError('Image exceeds the 5 MB upload limit.', 413);
  }

  const detected = detectImageMagicBytes(rawBuffer);
  if (!detected) {
    throw new MediaValidationError(
      'File signature rejected. Only genuine PNG, JPEG, WebP, or GIF images are allowed (SVG and executable files are blocked).'
    );
  }

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS }).metadata();
  } catch {
    throw new MediaValidationError('Unable to decode image file. It may be corrupted.');
  }

  if (!metadata.width || !metadata.height) {
    throw new MediaValidationError('Could not determine image dimensions.');
  }

  // Resize + strip EXIF metadata + convert to optimized WebP
  const mainResult = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS })
    .rotate()
    .resize({
      width: MAX_IMAGE_DIMENSION,
      height: MAX_IMAGE_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82, effort: 4 })
    .toBuffer({ resolveWithObject: true });

  const thumbResult = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS })
    .rotate()
    .resize({
      width: THUMB_IMAGE_DIMENSION,
      height: THUMB_IMAGE_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 76, effort: 3 })
    .toBuffer();

  const id = `med-${crypto.randomUUID()}`;
  const originalName = sanitizeImageFilename(params.originalName);
  const altText = String(params.altText || '').trim().slice(0, 220);

  return {
    id,
    url: `/api/media/${id}`,
    thumbUrl: `/api/media/${id}?variant=thumb`,
    originalName,
    mimeType: 'image/webp',
    width: mainResult.info.width,
    height: mainResult.info.height,
    sizeBytes: mainResult.data.length,
    altText,
    dataBase64: mainResult.data.toString('base64'),
    thumbBase64: thumbResult.toString('base64'),
    createdAt: new Date().toISOString(),
  };
}
