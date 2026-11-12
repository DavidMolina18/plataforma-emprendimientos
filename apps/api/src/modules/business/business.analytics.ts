import type { RequestHandler } from 'express';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { featureError, galleryProjection } from './business.gallery';

/** Per-process burst guard, not identity/deduplication or a distributed quota.
 * No forwarded headers are trusted here. Entries expire and memory is bounded.
 * At capacity fail closed rather than evicting a sender's active quota. */
export function createClickLimiter(now = Date.now): RequestHandler {
  const senders = new Map<string, { start: number; count: number }>();
  let globalStart = now();
  let globalCount = 0;
  return (req, res, next) => {
    const time = now();
    if (time - globalStart >= 60_000) { globalStart = time; globalCount = 0; }
    for (const [key, entry] of senders) if (time - entry.start >= 60_000) senders.delete(key);
    const key = req.socket.remoteAddress ?? 'unknown';
    const entry = senders.get(key) ?? { start: time, count: 0 };
    if (entry.count >= 30 || globalCount >= 600 || (!senders.has(key) && senders.size >= 2000)) {
      res.set('Retry-After', '60');
      next(new ApiError(429, 'Too many WhatsApp click requests'));
      return;
    }
    entry.count += 1;
    globalCount += 1;
    senders.set(key, entry);
    next();
  };
}

export const recordWhatsappClick = asyncHandler(async (req, res) => {
  if (req.body != null && (typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length)) {
    throw ApiError.badRequest('Click events accept no client fields');
  }
  const { data, error } = await getSupabaseDbAdmin().rpc('record_whatsapp_click', { target_business: req.params.id as string });
  if (error) throw featureError(error);
  if (data !== true) throw ApiError.notFound('Approved business not found');
  res.status(202).json({ success: true, data: null });
});

export const analyticsNoStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  res.vary('Authorization');
  next();
};

export const getBusinessAnalytics = asyncHandler(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const db = getSupabaseDbAdmin();
  // Match /me exactly: newest business owned by the session, not a client ID.
  const { data: business, error } = await db.from('businesses').select('id,views_count')
    .eq('owner_id', req.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw featureError(error);
  if (!business) { res.json({ success: true, data: null }); return; }
  const clicks = await db.from('whatsapp_clicks').select('id', { count: 'exact', head: true }).eq('business_id', business.id);
  if (clicks.error) throw featureError(clicks.error);
  if (clicks.count == null) throw ApiError.internal('WhatsApp click count unavailable');
  const gallery = await db.from('business_gallery').select(galleryProjection).eq('business_id', business.id)
    .is('deleted_at', null).order('display_order', { ascending: true }).order('id', { ascending: true });
  if (gallery.error) throw featureError(gallery.error);
  res.json({ success: true, data: {
    views_count: business.views_count ?? 0, total_whatsapp_clicks: clicks.count, gallery: gallery.data ?? [],
  } });
});
