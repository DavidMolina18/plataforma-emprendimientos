import { z } from 'zod';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { telemetryDb } from '../telemetry/telemetry.database';

export const telemetryDaysSchema = z.object({
  days: z.coerce.number().int().refine((value) => [7, 30, 90].includes(value)).default(30),
});

const counter = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number).pipe(z.number().finite().int().nonnegative());
const seriesSchema = z.array(z.object({
  day: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/),
  profile_views: counter,
  qr_scans: counter,
  whatsapp_clicks: counter,
  directions_clicks: counter,
}));

export const getPeriodAnalytics = asyncHandler(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized();
  const id = req.params.id as string;
  const { days } = req.query as unknown as z.infer<typeof telemetryDaysSchema>;
  const { data: business, error: businessError } = await getSupabaseDbAdmin()
    .from('businesses').select('id,owner_id').eq('id', id).maybeSingle();
  if (businessError) throw ApiError.internal(businessError.message);
  if (!business) throw ApiError.notFound('Business not found');
  if (business.owner_id !== req.user.id && req.user.role !== 'ADMIN') {
    throw ApiError.forbidden('Business analytics access denied');
  }
  const { data, error } = await telemetryDb().rpc('get_business_telemetry', {
    p_business_id: id, p_days: days,
  });
  if (error) throw ApiError.internal(error.message);
  const parsed = seriesSchema.safeParse(data);
  if (!parsed.success) throw ApiError.internal('Invalid business telemetry response');
  const series = parsed.data;
  const summary = {
    totalViews: 0,
    totalQrScans: 0,
    totalWhatsappClicks: 0,
    totalDirectionsClicks: 0,
    conversionRate: 0,
  };
  for (const row of series) {
    summary.totalViews += row.profile_views + row.qr_scans;
    summary.totalQrScans += row.qr_scans;
    summary.totalWhatsappClicks += row.whatsapp_clicks;
    summary.totalDirectionsClicks += row.directions_clicks;
  }
  summary.conversionRate = Math.round(
    ((summary.totalWhatsappClicks + summary.totalDirectionsClicks) / Math.max(summary.totalViews, 1)) * 1000,
  ) / 10;
  res.json({ success: true, data: { days, summary, series } });
});
