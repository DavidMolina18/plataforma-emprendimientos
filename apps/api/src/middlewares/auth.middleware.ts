import type { Request, RequestHandler } from 'express';
import { getSupabaseAuthAdmin, getSupabaseDbAdmin } from '../config/supabase';
import { ApiError } from '../utils/api-error';
import { asyncHandler } from '../utils/async-handler';

/**
 * Verify the Supabase JWT from `Authorization: Bearer <token>`, load the
 * matching `profiles` row and attach it to `req.user`.
 */
export const requireAuth: RequestHandler = asyncHandler(
  async (req: Request, _res, next): Promise<void> => {
    const header = req.headers.authorization;

    if (!header) {
      throw ApiError.unauthorized('Missing authentication token');
    }

    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw ApiError.unauthorized('Invalid authorization header format');
    }

    // Token validation is auth-lifecycle I/O (auth client), while the
    // profile lookup is database I/O (db client) — never mix them on one
    // instance, see the rationale on getSupabaseDbAdmin.
    const { data, error } = await getSupabaseAuthAdmin().auth.getUser(token);
    if (error || !data.user) {
      throw ApiError.unauthorized('Invalid or expired token');
    }

    const { data: profile, error: profileError } = await getSupabaseDbAdmin()
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profileError || !profile) {
      throw ApiError.unauthorized('Profile not found');
    }

    req.user = profile;
    next();
  },
);
