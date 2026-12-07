import { randomUUID } from 'node:crypto';
import { getSupabaseDbAdmin } from '../config/supabase';
import { ApiError } from '../utils/api-error';
import {
  detectImageKind,
  imageKindExtension,
  imageKindMimeType,
} from '../utils/image-sniff';

/**
 * Supabase Storage service for business images.
 *
 * NOTE ON THE BUCKET: `business-assets` is a PUBLIC bucket by design — the
 * endpoint returns public URLs that are consumed directly by web clients
 * (`<img src>`), so bucket-level public read access is required. If this
 * service creates the missing bucket it always creates it public; if it
 * already exists it MUST have been configured public beforehand.
 */
export const BUCKET_NAME = 'business-assets' as const;

export type ImageFolder = 'logos' | 'covers';

/** Short-hand for the admin client's Storage API. */
function getAdminStorage() {
  return getSupabaseDbAdmin().storage;
}

/**
 * Verify the target bucket exists, creating it (public) when missing.
 * Validate public state on every operation; never change an existing bucket's
 * visibility. The injected boundary keeps tests independent of configured clients.
 */
export async function ensurePublicBusinessBucket(
  storage: Pick<ReturnType<typeof getAdminStorage>, 'listBuckets' | 'createBucket'>,
): Promise<void> {
  let isPublic = false;
  try {
    const read = async () => {
      const result = await storage.listBuckets();
      if (result.error || !Array.isArray(result.data)) throw new Error('Bucket metadata unavailable');
      return result.data.find((bucket) => bucket.id === BUCKET_NAME && bucket.name === BUCKET_NAME);
    };
    let bucket = await read();
    if (!bucket) {
      // A failed creation may have raced another process. Re-read the winner,
      // never infer public readiness from a duplicate/error message.
      try { await storage.createBucket(BUCKET_NAME, { public: true }); } catch { /* Revalidate below. */ }
      bucket = await read();
      if (!bucket) throw new Error('Bucket creation not confirmed');
    }
    isPublic = bucket.public === true;
  } catch {
    throw ApiError.internal('Unable to prepare storage bucket business-assets; ask an operator to verify storage access');
  }
  if (!isPublic) {
    throw ApiError.internal('Storage bucket business-assets must be public; ask an operator to review its configuration');
  }
}

/**
 * Upload one in-memory image to Supabase Storage and return its public URL.
 *
 * The payload is re-sniffed (magic bytes) as a defensive check — the
 * controller already validated content + mimetype consistency. The object
 * path is `<folder>/<uuid><canonical extension>` so simultaneous uploads of
 * the same filename never collide. A bucket that silently vanished between
 * verification and upload triggers exactly one readiness-checking retry.
 */
export async function uploadImageToSupabase(
  file: Express.Multer.File,
  folder: ImageFolder,
): Promise<string> {
  const kind = detectImageKind(file.buffer);
  if (!kind) {
    throw ApiError.badRequest('Invalid image content');
  }

  const path = `${folder}/${randomUUID()}${imageKindExtension(kind)}`;
  const contentType = imageKindMimeType(kind);

  await ensurePublicBusinessBucket(getAdminStorage());

  const { error } = await getAdminStorage()
    .from(BUCKET_NAME)
    .upload(path, file.buffer, { contentType, upsert: false });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes('not found') || message.includes('does not exist')) {
      // Bucket verified moments ago but reported missing: revalidate
      // (bucket may have been deleted externally) and retry exactly once.
      await ensurePublicBusinessBucket(getAdminStorage());

      const { error: retryError } = await getAdminStorage()
        .from(BUCKET_NAME)
        .upload(path, file.buffer, { contentType, upsert: false });

      if (retryError) {
        throw ApiError.internal(`Failed to upload image: ${retryError.message}`);
      }
    } else {
      throw ApiError.internal(`Failed to upload image: ${error.message}`);
    }
  }

  const { data } = getAdminStorage().from(BUCKET_NAME).getPublicUrl(path);
  if (!data || !data.publicUrl) {
    throw ApiError.internal('Failed to obtain public URL');
  }

  return data.publicUrl;
}
