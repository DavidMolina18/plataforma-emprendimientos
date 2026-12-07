import type { SupabaseClient } from '../../config/supabase';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import type { HoursDatabase, OpeningHours } from './business.hours';

export function hoursDb(): SupabaseClient<HoursDatabase> {
  return getSupabaseDbAdmin() as unknown as SupabaseClient<HoursDatabase>;
}

/** Exact ownership is enforced on the write itself, never inferred from role. */
export const updateOpeningHours = asyncHandler(async (req, res) => {
  if (!req.user) throw ApiError.unauthorized('Authentication required');
  const { opening_hours } = req.body as { opening_hours: OpeningHours };
  const { data, error } = await hoursDb().from('businesses')
    .update({ opening_hours, updated_at: new Date().toISOString() })
    .eq('id', req.params.id as string)
    .eq('owner_id', req.user.id)
    .select('opening_hours')
    .maybeSingle();

  if (error) throw ApiError.internal(error.message);
  if (!data) throw ApiError.notFound('Business not found');
  res.status(200).json({ success: true, data });
});
