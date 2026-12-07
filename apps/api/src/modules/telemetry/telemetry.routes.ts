import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { validate } from '../../middlewares/validate.middleware';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { createClickLimiter } from '../business/business.analytics';
import { telemetryDb } from './telemetry.database';

export const telemetrySchema = z.object({
  businessId: z.string().uuid(),
  eventType: z.enum(['profile_view', 'qr_scan', 'whatsapp_click', 'directions_click']),
  source: z.string().trim().max(40).optional().default('web'),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

/** Optional compatibility, never a queue or a promise of eventual delivery. */
async function recordLegacyWhatsapp(businessId: string): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      resolve();
      controller.abort();
    }, 250);
  });
  try {
    // Observe rejection even if the transport ignores abort and settles later.
    const request = Promise.resolve(getSupabaseDbAdmin()
      .rpc('record_whatsapp_click', { target_business: businessId })
      .abortSignal(controller.signal)).then(() => {}, () => {});
    await Promise.race([request, deadline]);
  } catch {
    // A synchronous client/transport failure cannot invalidate the main insert.
  } finally {
    clearTimeout(timer);
  }
}

export const recordTelemetry = asyncHandler(async (req, res) => {
  const input = req.body as z.infer<typeof telemetrySchema>;
  const { error } = await telemetryDb().from('business_telemetry_events').insert({
    business_id: input.businessId,
    event_type: input.eventType,
    source: input.source,
    metadata: input.metadata,
  });
  if (error) throw ApiError.internal(error.message);
  if (input.eventType === 'whatsapp_click') await recordLegacyWhatsapp(input.businessId);
  res.status(202).json({ success: true });
});

export const telemetryRouter = Router();
telemetryRouter.post('/', createClickLimiter(Date.now, { message: 'Too many telemetry requests' }),
  validate(telemetrySchema), recordTelemetry);
