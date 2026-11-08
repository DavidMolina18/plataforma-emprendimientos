import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ApiError } from '../utils/api-error';
import { detectImageKind, imageKindMimeType } from '../utils/image-sniff';

/**
 * Multipart upload configuration for business images.
 *
 * Files are kept in memory (`memoryStorage`) because they are streamed
 * straight to Supabase Storage: no temporary disk space, no cleanup.
 *
 * Limits: 5MB per file, at most 2 files per request (one `logo` + one
 * `cover`). The `fileFilter` is a CHEAP mimetype allowlist only — the header
 * is client-controlled, so real content validation happens later per file
 * via `assertImageBuffers` (see `detectImageKind`).
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype));
  },
});

/**
 * Multer error code -> HTTP response mapping for the fields wrapper below.
 * Everything we don't explicitly map is delegated to `next(err)` so the
 * global error middleware keeps handling unknown failures.
 */
function handleMulterError(err: unknown, next: NextFunction): void {
  if (!(err instanceof multer.MulterError)) {
    next(err);
    return;
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    // 413 Payload Too Large: `ApiError` exposes a public constructor and no
    // 413 static factory, so the status is spelled out directly.
    next(new ApiError(413, 'File exceeds the maximum size of 5MB'));
    return;
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    next(ApiError.badRequest('Unexpected file field. Only "logo" and "cover" are allowed'));
    return;
  }

  next(err);
}

/**
 * Accept exactly one `logo` and/or one `cover` multipart file. Extra file
 * fields or oversized payloads are rejected through `handleMulterError`.
 */
export const uploadImages: (req: Request, res: Response, next: NextFunction) => void = (
  req,
  res,
  next,
) => {
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ])(req, res, (err) => handleMulterError(err, next));
};

/**
 * Validate the CONTENT of every uploaded file against its magic bytes.
 *
 * Multer's `fileFilter` cannot inspect the body payload (it fires per part
 * as bytes stream in), so this is the authoritative content check and the
 * controller calls it right after the upload middleware. It FAILS CLOSED:
 * a missing `logo` (optional upload) is fine, but any file whose bytes do
 * not match the declared image format is a 400 with the field name in the
 * message.
 */
export function assertImageBuffers(
  files: Record<string, Express.Multer.File[] | undefined>,
): void {
  for (const field of ['logo', 'cover'] as const) {
    const file = files[field]?.[0];
    if (!file) continue;

    const kind = detectImageKind(file.buffer);
    if (!kind || imageKindMimeType(kind) !== file.mimetype) {
      throw ApiError.badRequest(`${field}: Invalid image content`);
    }
  }
}
