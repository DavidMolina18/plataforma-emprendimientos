import { Router } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@plataforma/shared';
import { z } from 'zod';
import { getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';

export type BusinessDrop = {
  id: string;
  business_id: string;
  title: string;
  description: string | null;
  expires_at: string;
  created_at: string;
};

// API-local contract for the user-confirmed deployed table; shared generation is unchanged.
type DropsDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables'> & {
    Tables: Database['public']['Tables'] & {
      business_drops: {
        Row: BusinessDrop;
        Insert: Omit<BusinessDrop, 'id' | 'created_at'>;
        Update: Partial<Omit<BusinessDrop, 'id' | 'created_at'>>;
        Relationships: [{
          foreignKeyName: 'business_drops_business_id_fkey';
          columns: ['business_id'];
          isOneToOne: false;
          referencedRelation: 'businesses';
          referencedColumns: ['id'];
        }];
      };
    };
  };
};

function dropsDb(): SupabaseClient<DropsDatabase> {
  return getSupabaseDbAdmin() as unknown as SupabaseClient<DropsDatabase>;
}

export const createDropSchema = z.object({
  title: z.string().trim().min(4).max(90),
  description: z.string().trim().max(240).nullable().optional(),
  durationHours: z.union([z.literal(24), z.literal(48)]).default(24),
});
export const dropParamsSchema = z.object({ id: z.string().uuid(), dropId: z.string().uuid() });
const dropProjection = 'id,business_id,title,description,expires_at,created_at';

type ActiveDrop = Pick<BusinessDrop, 'id' | 'title' | 'description' | 'expires_at'>;

/** Call only with businesses already admitted by the public APPROVED query. */
export async function enrichActiveDrops<T extends { id: string }>(
  businesses: T[],
): Promise<(T & { active_drop: ActiveDrop | null; has_active_drop: boolean })[]> {
  if (businesses.length === 0) return [];
  const { data, error } = await dropsDb().from('business_drops')
    .select(dropProjection)
    .in('business_id', businesses.map((business) => business.id))
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  if (error) throw ApiError.internal(error.message);
  const latest = new Map<string, ActiveDrop>();
  for (const drop of data ?? []) {
    if (!latest.has(drop.business_id)) {
      const { id, title, description, expires_at } = drop;
      latest.set(drop.business_id, { id, title, description, expires_at });
    }
  }
  return businesses.map((business) => ({
    ...business,
    active_drop: latest.get(business.id) ?? null,
    has_active_drop: latest.has(business.id),
  }));
}

export const dropsRouter = Router();
dropsRouter.get('/', asyncHandler(async (_req, res) => {
  const { data, error } = await dropsDb().from('business_drops')
    .select(`${dropProjection},business:businesses!inner(id,name,slug,logo_image,modality,address,category:categories(id,name,slug))`)
    .eq('business.status', 'APPROVED')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) throw ApiError.internal(error.message);
  res.status(200).json({ success: true, data: data ?? [] });
}));

export const requireDropOwner = asyncHandler(async (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  const { data, error } = await getSupabaseDbAdmin().from('businesses').select('id')
    .eq('id', req.params.id as string).eq('owner_id', req.user.id).maybeSingle();
  if (error) throw ApiError.internal(error.message);
  if (!data) throw ApiError.notFound('Owned business not found');
  next();
});

export const createDrop = asyncHandler(async (req, res) => {
  const businessId = req.params.id as string;
  const input = req.body as z.infer<typeof createDropSchema>;
  const now = new Date();
  const db = dropsDb();
  // Two writes, not a transaction: concurrent creates may leave multiple active
  // rows, and a failed insert after expiration may leave no active drop.
  const expired = await db.from('business_drops').update({ expires_at: now.toISOString() })
    .eq('business_id', businessId).gt('expires_at', now.toISOString());
  if (expired.error) throw ApiError.internal(expired.error.message);
  const { data, error } = await db.from('business_drops').insert({
    business_id: businessId,
    title: input.title,
    description: input.description ?? null,
    expires_at: new Date(now.getTime() + input.durationHours * 60 * 60 * 1000).toISOString(),
  }).select(dropProjection).single();
  if (error) throw ApiError.internal(error.message);
  res.status(201).json({ success: true, data });
});

export const deleteDrop = asyncHandler(async (req, res) => {
  const { data, error } = await dropsDb().from('business_drops')
    .update({ expires_at: new Date().toISOString() })
    .eq('business_id', req.params.id as string).eq('id', req.params.dropId as string)
    .select('id').maybeSingle();
  if (error) throw ApiError.internal(error.message);
  if (!data) throw ApiError.notFound('Drop not found');
  res.status(200).json({ success: true, data });
});
