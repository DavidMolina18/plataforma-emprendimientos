import type { Request, Response } from 'express';
import slugify from 'slugify';
import type { CreateBusinessInput, Database, Tables } from '@plataforma/shared';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { assertImageBuffers } from '../../middlewares/upload.middleware';
import { uploadImageToSupabase, type ImageFolder } from '../../services/storage.service';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { featureError } from './business.gallery';
import { ownerReadStep } from './business.owner-read';
import { enrichActiveDrops } from './business.drops';
import type { MapBusinessesQuery, NearbyBusinessesQuery, UpdateBusinessWithHoursInput as UpdateBusinessInput } from './business.validation';
import type { HoursDatabase } from './business.hours';
import { hoursDb } from './business.hours.persistence';

type Business = Tables<'businesses'>;
type BusinessStatus = Database['public']['Enums']['business_status'];

const MAX_SLUG_PROBES = 50;
const MAX_INSERT_RETRIES = 5;

function spatialPayload(input: UpdateBusinessInput) {
  const { latitude, longitude, modality, deliveryZones } = input;
  return {
    latitude,
    longitude,
    location: modality !== 'ONLINE' && typeof latitude === 'number' && typeof longitude === 'number'
      ? `POINT(${longitude} ${latitude})`
      : null,
    delivery_zones: deliveryZones,
    ...(modality === undefined ? {} : { modality }),
  };
}

function editablePayload(input: UpdateBusinessInput): HoursDatabase['public']['Tables']['businesses']['Update'] {
  return {
    name: input.name,
    tagline: input.tagline,
    story: input.story,
    whatsapp: input.whatsapp,
    address: input.address,
    category_id: input.categoryId,
    logo_image: input.logoUrl,
    cover_image: input.coverUrl,
    ...spatialPayload(input),
    ...(input.opening_hours === undefined ? {} : { opening_hours: input.opening_hours }),
    updated_at: new Date().toISOString(),
  };
}

/** Private moderation listing; the route authenticates before validating status. */
export const getByStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw ApiError.unauthorized('Authentication required');
  if (req.user.role !== 'ADMIN') throw ApiError.forbidden('Administrator access required');

  const { status } = req.query as { status: BusinessStatus };
  const { data, error } = await getSupabaseDbAdmin()
    .from('businesses')
    .select('*, category:categories(*), owner:profiles!businesses_owner_id_fkey(name,email)')
    .eq('status', status)
    .order('created_at', { ascending: false });

  if (error) throw ApiError.internal(error.message);
  res.set('Cache-Control', 'private, no-store');
  res.vary('Authorization');
  res.status(200).json({ success: true, data: data ?? [] });
});

/**
 * Check whether a slug is already taken by any business (approved or not).
 */
async function slugExists(slug: string): Promise<boolean> {
  const { data, error } = await getSupabaseDbAdmin()
    .from('businesses')
    .select('slug')
    .eq('slug', slug)
    .limit(1);

  if (error) throw ApiError.internal(error.message);
  return Boolean(data && data.length > 0);
}

/**
 * Resolve a unique slug for a business name: base slug first, then
 * `base-2`, `base-3`, ... probing against the database. The insert step
 * additionally retries on a slug unique violation (two users racing for
 * the same slug in between check and insert) with a timestamp suffix.
 */
async function resolveUniqueSlug(name: string): Promise<{ base: string; slug: string }> {
  const base = slugify(name, { lower: true, strict: true });

  if (!(await slugExists(base))) {
    return { base, slug: base };
  }

  for (let attempt = 2; attempt < MAX_SLUG_PROBES; attempt += 1) {
    const candidate = `${base}-${attempt}`;
    if (!(await slugExists(candidate))) {
      return { base, slug: candidate };
    }
  }

  throw ApiError.conflict('Could not allocate a unique slug for this business name');
}

/**
 * GET /api/v1/businesses
 *
 * Public listing of APPROVED businesses, newest first, optionally filtered
 * by category via the validated `categoryId` query parameter.
 */
export const getAllApproved = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { categoryId } = req.query as { categoryId?: string };
  const supabase = getSupabaseDbAdmin();

  let query = supabase
    .from('businesses')
    .select('*, category:categories(*)')
    .eq('status', 'APPROVED')
    .order('created_at', { ascending: false });

  if (categoryId) {
    query = query.eq('category_id', categoryId);
  }

  const { data, error } = await query;
  if (error) throw ApiError.internal(error.message);

  res.status(200).json({ success: true, data: await enrichActiveDrops(data ?? []) });
});

/** Preserve the deployed nearby RPC's projection and distance ordering. */
export const getNearby = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { lat, lng, radiusKm, categoryId, search } = req.query as unknown as NearbyBusinessesQuery;
  const { data, error } = await getSupabaseDbAdmin().rpc('get_nearby_businesses', {
    user_lat: lat,
    user_lng: lng,
    radius_meters: radiusKm ? radiusKm * 1000 : null,
    p_category_id: categoryId || null,
    p_search: search || null,
  });
  if (error) throw ApiError.internal(error.message);
  res.status(200).json({ success: true, data });
});

/** The deployed bounds RPC must enforce public projection and APPROVED gating. */
export const getMap = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { minLng, minLat, maxLng, maxLat, categoryId, search } = req.query as unknown as MapBusinessesQuery;
  const { data, error } = await getSupabaseDbAdmin().rpc('get_businesses_in_bounds', {
    min_lng: minLng,
    min_lat: minLat,
    max_lng: maxLng,
    max_lat: maxLat,
    p_category_id: categoryId ?? null,
    p_search: search ?? null,
  });
  if (error) throw ApiError.internal(error.message);
  res.status(200).json({ success: true, data: data ?? [] });
});

/** Log original database failures before the detail handler converts them. */
async function detailQuery<T extends { error: unknown }>(query: PromiseLike<T>): Promise<T> {
  let result: T;
  try {
    result = await query;
  } catch (error) {
    console.error('[GET /businesses/:slug] Error detallado:', error);
    throw error;
  }
  if (result.error) {
    console.error('[GET /businesses/:slug] Error detallado:', result.error);
  }
  return result;
}

/**
 * GET /api/v1/businesses/:slug
 *
 * Public detail of an APPROVED business by slug, incrementing its view
 * counter. The increment tries the strictly atomic SQL function first
 * (see apps/api/sql/0001_atomic_increment_views.sql) and falls back to a
 * read-modify-write update when the migration has not been applied yet,
 * so the endpoint keeps working either way.
 */
export const getBySlug = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { slug } = req.params as { slug: string };
  const supabase = hoursDb();

  const { data: business, error } = await detailQuery(supabase
    .from('businesses')
    .select('id,name,slug,tagline,story,whatsapp,category_id,logo_image,cover_image,views_count,status,created_at,updated_at,address,instagram_url,latitude,longitude,modality,delivery_zones,opening_hours,category:categories(id,name,slug)')
    .eq('slug', slug)
    .eq('status', 'APPROVED')
    .maybeSingle());

  if (error) throw ApiError.internal(error.message);
  if (!business) throw ApiError.notFound('Business not found');

  const gallery = await detailQuery(supabase.rpc('public_business_gallery', { target_business: business.id }));
  if (gallery.error) throw featureError(gallery.error);
  if (gallery.data === null) throw ApiError.notFound('Business not found');
  const [enrichedBusiness] = await enrichActiveDrops([business]);

  // supabase-js cannot express SQL-only increments in a plain update; the
  // RPC executes the atomic `views_count = coalesce(views_count, 0) + 1`.
  let viewsCount = business.views_count;
  try {
    const rpc = await (
      supabase.rpc as unknown as (
        fn: string,
        args?: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string; code: string | null } | null }>
    )('increment_business_views', { target_slug: slug });

    if (rpc.error?.code === 'PGRST202') {
      // Missing RPC: retain the existing non-atomic compatibility fallback.
      const { error: updateError } = await supabase
        .from('businesses')
        .update({ views_count: (business.views_count ?? 0) + 1 })
        .eq('slug', slug);
      if (!updateError) viewsCount = (business.views_count ?? 0) + 1;
    } else if (!rpc.error) {
      viewsCount = (business.views_count ?? 0) + 1;
    }
  } catch {
    // Optional analytics must not prevent an approved detail from being read.
  }

  // Report an increment only when the write acknowledged success.
  res.status(200).json({
    success: true,
    data: { ...enrichedBusiness, views_count: viewsCount, gallery: gallery.data },
  });
});

/**
 * GET /api/v1/businesses/me
 *
 * Authenticated retrieval of the business owned by `req.user`.
 */
export const getMyBusiness = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = req.user;
  if (!user) throw ApiError.unauthorized('Authentication required');

  const route = '/businesses/me';
  const supabase = await ownerReadStep(route, 'client-init', getSupabaseDbAdmin);
  const business = await ownerReadStep(route, 'business', async () => {
    const result = await supabase.from('businesses')
      .select('*, category:categories(*)').eq('owner_id', user.id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  });

  res.status(200).json({ success: true, data: business ?? null });
});

/**
 * PATCH /api/v1/businesses/me
 *
 * Authenticated update of the business owned by `req.user`.
 */
export const updateMyBusiness = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = req.user;
  if (!user) throw ApiError.unauthorized('Authentication required');

  const supabase = hoursDb();
  const updatePayload = editablePayload(req.body as UpdateBusinessInput);

  const { data: updated, error } = await supabase
    .from('businesses')
    .update(updatePayload)
    .eq('owner_id', user.id)
    .select('*, category:categories(*)')
    .maybeSingle();

  if (error) throw ApiError.internal(error.message);

  res.status(200).json({ success: true, data: updated });
});

/** Ownership is constrained on the actual write, including for administrators. */
export const updateById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw ApiError.unauthorized('Authentication required');
  const { id } = req.params as { id: string };
  const { data, error } = await hoursDb()
    .from('businesses')
    .update(editablePayload(req.body as UpdateBusinessInput))
    .eq('id', id)
    .eq('owner_id', req.user.id)
    .select('*, category:categories(*)')
    .maybeSingle();

  if (error) throw ApiError.internal(error.message);
  if (!data) throw ApiError.notFound('Business not found');
  res.status(200).json({ success: true, data });
});

/**
 * POST /api/v1/businesses
 *
 * Authenticated creation of a business owned by `req.user`. New businesses
 * start as PENDING; the slug is unique and generated from the name.
 */
export const create = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = req.user;
  if (!user) throw ApiError.unauthorized('Authentication required');

  const input = req.body as CreateBusinessInput;

  const { base, slug: initialSlug } = await resolveUniqueSlug(input.name);

  let slug = initialSlug;
  for (let attempt = 0; attempt < MAX_INSERT_RETRIES; attempt += 1) {
    const { data, error } = await getSupabaseDbAdmin()
      .from('businesses')
      .insert({
        name: input.name,
        // DB column is NOT NULL even though the API makes tagline optional.
        tagline: input.tagline ?? '',
        story: input.story,
        whatsapp: input.whatsapp,
        category_id: input.categoryId,
        logo_image: input.logoUrl ?? null,
        cover_image: input.coverUrl ?? null,
        address: input.address ?? null,
        ...spatialPayload(input),
        owner_id: user.id,
        slug,
        status: 'PENDING' as BusinessStatus,
      })
      .select('*')
      .single();

    if (!error) {
      res.status(201).json({ success: true, data });
      return;
    }

    // Unique violation while racing another insert for the same slug:
    // retry with a timestamp-derived suffix (base + timestamp is unique).
    if (error.code === '23505') {
      slug = `${base}-${Date.now()}`;
      continue;
    }

    throw ApiError.internal(error.message);
  }

  throw ApiError.conflict('Business slug is already taken, please retry');
});

/**
 * PATCH /api/v1/businesses/:id/status
 *
 * Admin-only status transition to APPROVED or REJECTED (the validated body
 * schema rejects PENDING). Idempotent: re-setting the same status is a no-op
 * update that still returns the row.
 */
export const updateStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params as { id: string };
  const { status } = req.body as { status: Extract<BusinessStatus, 'APPROVED' | 'REJECTED'> };
  const supabase = getSupabaseDbAdmin();

  const { data: existing, error: fetchError } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) throw ApiError.internal(fetchError.message);
  if (!existing) throw ApiError.notFound('Business not found');

  const { data, error } = await supabase
    .from('businesses')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw ApiError.internal(error.message);

  res.status(200).json({ success: true, data });
});

/**
 * POST /api/v1/businesses/upload
 *
 * Authenticated standalone image upload for business assets: multipart
 * fields `logo` and/or `cover` (each maxCount 1, 5MB, JPEG/PNG/WebP).
 *
 * The returned URLs are intended as payload for a later business
 * create/update call — they are NOT persisted to the `businesses` table
 * here: clients upload the files first, then save the URLs in the business
 * data mutation. Content is verified by magic bytes (declared mimetype is
 * client-controlled and only kept as a first cheap filter in Multer).
 */
export const uploadBusinessImages = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
    assertImageBuffers(files);

    const data: { logoUrl?: string; coverUrl?: string } = {};

    const logoFile = files.logo?.[0];
    if (logoFile) {
      data.logoUrl = await uploadImageToSupabase(logoFile, 'logos' satisfies ImageFolder);
    }

    const coverFile = files.cover?.[0];
    if (coverFile) {
      data.coverUrl = await uploadImageToSupabase(coverFile, 'covers' satisfies ImageFolder);
    }

    res.status(200).json({ success: true, data });
  },
);
