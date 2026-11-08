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

/** Whether the bucket's existence was already verified (avoids a listBuckets call per upload). */
let bucketReady = false;

/** Short-hand for the admin client's Storage API. */
function getAdminStorage() {
  return getSupabaseDbAdmin().storage;
}

/**
 * Verify the target bucket exists, creating it (public) when missing.
 * Results are cached in `bucketReady`; storage API failures surface the
 * original message wrapped in an `ApiError.internal` — never swallowed.
 */
async function ensureBucket(): Promise<void> {
  if (bucketReady) {
    return;
  }

  const storage = getAdminStorage();

  const { data: buckets, error: listError } = await storage.listBuckets();
  if (listError) {
    throw ApiError.internal(`Failed to prepare storage bucket: ${listError.message}`);
  }

  const exists = (buckets ?? []).some((bucket) => bucket.name === BUCKET_NAME);
  if (!exists) {
    const { error: createError } = await storage.createBucket(BUCKET_NAME, { public: true });
    if (createError) {
      // The bucket could have been created by a concurrent request between
      // the list and the create; a duplicate-name error means it is ready.
      if (!createError.message.toLowerCase().includes('already exists')) {
        throw ApiError.internal(`Failed to prepare storage bucket: ${createError.message}`);
      }
    }
  }

  bucketReady = true;
}

/**
 * Upload one in-memory image to Supabase Storage and return its public URL.
 *
 * The payload is re-sniffed (magic bytes) as a defensive check — the
 * controller already validated content + mimetype consistency. The object
 * path is `<folder>/<uuid><canonical extension>` so simultaneous uploads of
 * the same filename never collide. A bucket that silently vanished between
 * verification and upload triggers exactly one cache-clearing retry.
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

  await ensureBucket();

  const { error } = await getAdminStorage()
    .from(BUCKET_NAME)
    .upload(path, file.buffer, { contentType, upsert: false });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes('not found') || message.includes('does not exist')) {
      // Bucket verified moments ago but reported missing: clear the cache
      // (bucket may have been deleted externally) and retry exactly once.
      bucketReady = false;
      await ensureBucket();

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
