/**
 * Magic-byte sniffing for the image formats we accept.
 *
 * The `mimetype` reported by Multer comes from the client's `Content-Type`
 * header and is trivially spoofable, so it can never be trusted as proof of
 * content. This module inspects the actual payload bytes instead and is the
 * SINGLE source of truth: both `assertImageBuffers` (middleware) and
 * `uploadImageToSupabase` (service) read from here.
 */
export type ImageKind = 'jpeg' | 'png' | 'webp';

/** JPEG: SOI marker (FF D8) always followed by the first marker byte FF. */
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;

/** PNG: fixed 8-byte signature "\x89PNG". */
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47] as const;

/** WEBP: 'RIFF' container header at bytes 0-3 and 'WEBP' tag at bytes 8-11. */
const RIFF_TAG = 'RIFF';
const WEBP_TAG = 'WEBP';

/**
 * Detect the real image kind of a byte buffer by magic numbers.
 * Returns `null` when the buffer does not match any supported format
 * or is too short to be sniffed reliably.
 */
export function detectImageKind(buffer: Buffer): ImageKind | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  if (JPEG_MAGIC.every((byte, index) => buffer[index] === byte)) {
    return 'jpeg';
  }

  if (PNG_MAGIC.every((byte, index) => buffer[index] === byte)) {
    return 'png';
  }

  if (
    buffer.subarray(0, 4).toString('latin1') === RIFF_TAG &&
    buffer.subarray(8, 12).toString('latin1') === WEBP_TAG
  ) {
    return 'webp';
  }

  return null;
}

/** Canonical MIME type for a detected image kind. */
export function imageKindMimeType(kind: ImageKind): string {
  switch (kind) {
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
  }
}

/** Canonical file extension for a detected image kind (jpeg uses '.jpg'). */
export function imageKindExtension(kind: ImageKind): string {
  switch (kind) {
    case 'jpeg':
      return '.jpg';
    case 'png':
      return '.png';
    case 'webp':
      return '.webp';
  }
}
