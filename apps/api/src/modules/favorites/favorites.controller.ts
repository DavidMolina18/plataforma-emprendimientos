import type { Request, Response } from 'express';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';

export const listFavorites = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw ApiError.unauthorized('Authentication required');

  const { data, error } = await getSupabaseDbAdmin()
    .from('favorites')
    .select('business_id')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });

  if (error) throw ApiError.internal(error.message);
  const ids = (data ?? []).map((favorite) => favorite.business_id);
  res.status(200).json({ success: true, data: { ids, count: ids.length } });
});

export const toggleFavorite = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw ApiError.unauthorized('Authentication required');

  const { businessId } = req.params as { businessId: string };
  const userId = req.user.id;
  const database = getSupabaseDbAdmin();
  const { data: existing, error: lookupError } = await database
    .from('favorites')
    .select('business_id')
    .eq('user_id', userId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (lookupError) throw ApiError.internal(lookupError.message);

  const { error } = existing
    ? await database.from('favorites').delete().eq('user_id', userId).eq('business_id', businessId)
    : await database.from('favorites').insert({ user_id: userId, business_id: businessId });

  if (error) throw ApiError.internal(error.message);
  res.status(200).json({
    success: true,
    data: { business_id: businessId, is_favorite: !existing },
  });
});
