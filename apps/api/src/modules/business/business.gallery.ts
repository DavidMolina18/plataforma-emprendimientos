import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { BUCKET_NAME, ensurePublicBusinessBucket } from '../../services/storage.service';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { detectImageKind, imageKindExtension, imageKindMimeType } from '../../utils/image-sniff';

export const galleryImageParams = z.object({ id: z.string().uuid(), imageId: z.string().uuid() });
const captionSchema = z.object({ caption: z.string().trim().max(200).optional() }).strict();
export const galleryProjection = 'id,image_url,caption,display_order';

const galleryResponseSchema = z.object({
  id: z.string().uuid(), image_url: z.string().url(), caption: z.string().nullable(),
  display_order: z.number().int().min(0).max(4),
});

export function featureError(error: { code?: string; message: string }): ApiError {
  const categories: Record<string, string> = {
    PGRST202: 'Database function unavailable in schema cache',
    PGRST204: 'Database column unavailable in schema cache',
    PGRST205: 'Database table unavailable in schema cache',
    '42P01': 'Database relation unavailable',
    '42883': 'Database function unavailable',
    '42703': 'Database column unavailable',
    '42501': 'Database operation not permitted',
  };
  const code = error.code ?? '';
  return ApiError.internal(Object.prototype.hasOwnProperty.call(categories, code)
    ? categories[code] : 'WhatsApp/gallery database operation failed');
}

/** Runs BEFORE Multer: neither ADMIN nor a client owner ID grants ownership. */
export const requireGalleryOwner = asyncHandler(async (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  const { data, error } = await getSupabaseDbAdmin().from('businesses').select('id')
    .eq('id', req.params.id as string).eq('owner_id', req.user.id).maybeSingle();
  if (error) throw featureError(error);
  if (!data) throw ApiError.notFound('Owned business not found');
  next();
});

const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, parts: 2, fieldSize: 800, fieldNameSize: 50 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(ApiError.badRequest('Only JPEG, PNG and WebP images are supported'));
    } else cb(null, true);
  },
}).single('image');

export const uploadGalleryMultipart: RequestHandler = (req, res, next) => {
  multipart(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new ApiError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
        error.code === 'LIMIT_FILE_SIZE' ? 'Image exceeds 5MB' : 'Expected one image and optional caption'));
    } else next(error);
  });
};

function assertTrustedPath(businessId: string, path: string): void {
  const suffix = path.slice(`gallery/${businessId}/`.length);
  if (!path.startsWith(`gallery/${businessId}/`) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/.test(suffix)) {
    throw ApiError.internal('Invalid stored gallery path; cleanup requires operator recovery');
  }
}

async function removeObject(businessId: string, path: string): Promise<void> {
  assertTrustedPath(businessId, path);
  const { error } = await getSupabaseDbAdmin().storage.from(BUCKET_NAME).remove([path]);
  // A successful empty remove is also success (already absent). Never infer a
  // missing object from an arbitrary error message; bucket/auth errors must fail.
  if (error) throw ApiError.internal('Gallery storage cleanup failed; retry deletion');
}

export const uploadGallery = asyncHandler(async (req, res) => {
  const parsed = captionSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw ApiError.badRequest('Caption must be at most 200 characters; unknown fields are not allowed');
  const file = req.file;
  const kind = file && detectImageKind(file.buffer);
  // Validate the full PNG signature as well as the shared format sniff.
  const validPng = kind !== 'png' || file!.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!file || !kind || !validPng || imageKindMimeType(kind) !== file.mimetype) {
    throw ApiError.badRequest('A valid image with matching MIME type is required');
  }
  const businessId = req.params.id as string;
  const imageId = randomUUID();
  const path = `gallery/${businessId}/${imageId}${imageKindExtension(kind)}`;
  const db = getSupabaseDbAdmin();
  await ensurePublicBusinessBucket(db.storage);
  const bucket = db.storage.from(BUCKET_NAME);
  // Build the URL before writing any object so URL failures need no cleanup.
  const url = bucket.getPublicUrl(path).data.publicUrl;
  if (!url) throw ApiError.internal('Gallery storage URL unavailable');
  try {
    const uploaded = await bucket.upload(path, file.buffer, { contentType: imageKindMimeType(kind), upsert: false });
    if (uploaded.error) throw new Error('Storage upload rejected');
  } catch {
    console.error('Gallery upload failed; reconcile possible orphan object', { businessId, imageId });
    throw ApiError.internal('Gallery upload failed');
  }

  let result;
  try {
    result = await db.rpc('add_business_gallery', {
      target_business: businessId, target_owner: req.user!.id, image_id: imageId,
      target_url: url, target_path: path, target_caption: parsed.data.caption || null,
    });
  } catch {
    console.error('Gallery insert outcome unknown; reconcile object/row', { businessId, imageId });
    throw ApiError.internal('Gallery save outcome unknown; refresh before retrying');
  }
  if (result.error) {
    // Only definite PostgreSQL rejections can be compensated blindly. A
    // transport timeout may have committed: retain that object for recovery.
    const rejected = /^(22|23|42)/.test(result.error.code ?? '') ||
      ['P0001', 'PGRST202', 'PGRST205'].includes(result.error.code ?? '');
    if (rejected) {
      try { await removeObject(businessId, path); }
      catch {
        console.error('Gallery upload compensation failed', { businessId, imageId });
        throw ApiError.internal('Gallery save rejected and storage cleanup failed; operator recovery required');
      }
    } else {
      console.error('Gallery insert outcome unknown; reconcile object/row', { businessId, imageId });
      throw ApiError.internal('Gallery save outcome unknown; refresh before retrying');
    }
    if (result.error.code === 'P0001' || result.error.code === '23505') {
      throw ApiError.conflict('Gallery has five images or cleanup pending; refresh before retrying');
    }
    if (result.error.code === '42501') throw ApiError.notFound('Owned business not found');
    throw featureError(result.error);
  }
  const saved = galleryResponseSchema.safeParse(result.data);
  if (!saved.success) throw ApiError.internal('Gallery save returned no valid image; refresh before retrying');
  res.status(201).json({ success: true, data: saved.data });
});

export const deleteGallery = asyncHandler(async (req, res) => {
  const { id: businessId, imageId } = req.params as { id: string; imageId: string };
  const db = getSupabaseDbAdmin();
  const { data: image, error } = await db.from('business_gallery').select('*')
    .eq('business_id', businessId).eq('id', imageId).maybeSingle();
  if (error) throw featureError(error);
  if (!image) throw ApiError.notFound('Gallery image not found');
  assertTrustedPath(businessId, image.storage_path);
  await ensurePublicBusinessBucket(db.storage);
  // Hide first. Any subsequent failure leaves a retryable tombstone, never an
  // active row whose object this request removed. Do not restore on failure.
  const hidden = await db.from('business_gallery').update({ deleted_at: new Date().toISOString() })
    .eq('business_id', businessId).eq('id', imageId).select('id').maybeSingle();
  if (hidden.error) throw featureError(hidden.error);
  if (!hidden.data) throw ApiError.notFound('Gallery image not found');
  try { await removeObject(businessId, image.storage_path); }
  catch (cleanupError) {
    console.error('Gallery tombstone storage cleanup pending', { businessId, imageId });
    throw cleanupError;
  }
  const removed = await db.from('business_gallery').delete().eq('business_id', businessId).eq('id', imageId);
  if (removed.error) {
    console.error('Gallery tombstone row cleanup pending', { businessId, imageId });
    throw ApiError.internal('Gallery row cleanup failed; retry deletion');
  }
  res.status(200).json({ success: true, data: { id: imageId } });
});
