import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import type { SearchQuery } from './search.validation';

export const search = asyncHandler(async (req, res): Promise<void> => {
  const { q, limit } = req.query as unknown as SearchQuery;
  const supabase = getSupabaseDbAdmin();
  const [businesses, categories] = await Promise.all([
    supabase.rpc('search_businesses_spotlight', { p_query: q, p_limit: limit }),
    supabase.from('categories').select('id, name, slug').ilike('name', `%${q}%`).limit(4),
  ]);
  if (businesses.error) throw ApiError.internal(businesses.error.message);
  if (categories.error) throw ApiError.internal(categories.error.message);
  res.status(200).json({
    success: true,
    data: { businesses: businesses.data ?? [], categories: categories.data ?? [] },
  });
});
