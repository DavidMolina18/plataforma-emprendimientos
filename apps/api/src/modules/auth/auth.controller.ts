import type { Request, Response } from 'express';
import { getSupabaseAuthAdmin, getSupabaseDbAdmin } from '../../config/supabase';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';

const ALREADY_REGISTERED_PATTERN = /already\s+(registered|exists)/i;
const DUPLICATE_KEY_PATTERN = /duplicate key|unique constraint/i;

/**
 * POST /api/v1/auth/register
 *
 * Body has already been validated by `registerSchema` upstream. Creates the
 * Supabase auth user, then inserts the matching `profiles` row.
 */
export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { name, email, password } = req.body as { name: string; email: string; password: string };
  const authClient = getSupabaseAuthAdmin();

  // Server-driven creation through the ADMIN auth API:
  // - runs with the service-role key the backend already uses,
  // - returns no user session (the client authenticates via /login after),
  // - `email_confirm: true` marks the account as confirmed so /login works
  //   immediately without waiting for an email round-trip.
  const { data, error } = await authClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });

  if (error) {
    // Log the full Supabase error object (code, status, message) — the
    // surfaced ApiError only carries `.message`, and underlying causes
    // (invalid project URL, key format, project paused) live on this object.
    console.error('[register] Supabase createUser failed:', error);
    if (ALREADY_REGISTERED_PATTERN.test(error.message)) {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw ApiError.badRequest(error.message);
  }

  const userId = data.user?.id;
  if (!userId) {
    throw ApiError.internal('Registration succeeded but Supabase returned no user');
  }

  // Database I/O runs on the dedicated DB client (service-role context is
  // guaranteed there; see getSupabaseDbAdmin for the rationale).
  const dbClient = getSupabaseDbAdmin();
  const { data: profile, error: profileError } = await dbClient
    .from('profiles')
    .insert({ id: userId, email, name, role: 'USER' })
    .select('*')
    .single();

  // Surface the raw insert error for diagnostics; the ApiError raised below
  // only carries the message, not code/status/details.
  if (profileError) {
    console.error('[register] Error al crear perfil:', profileError);
  }

  if (!profileError) {
    res.status(201).json({ success: true, data: { user: profile } });
    return;
  }

  // A pre-existing DB trigger (profile created on auth signup) may have
  // inserted the row between signUp and this insert, causing a unique
  // violation. Treat that as success: fetch the pre-created profile and
  // return it so the caller sees a consistent 201 either way.
  const duplicate = profileError.code === '23505' || DUPLICATE_KEY_PATTERN.test(profileError.message)
  if (duplicate) {
    const { data: existing, error: fetchError } = await dbClient
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (fetchError || !existing) {
      throw ApiError.internal(
        `Profile could not be created after duplicate conflict: ${fetchError?.message}`,
      );
    }

    res.status(201).json({ success: true, data: { user: existing } });
    return;
  }

  throw ApiError.internal(profileError.message);
});

/**
 * POST /api/v1/auth/login
 *
 * Authenticated via Supabase with email/password, then loads the profile.
 * Authentication failures never reveal whether the email exists.
 */
export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body as { email: string; password: string };
  const authClient = getSupabaseAuthAdmin();

  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error || !data.user || !data.session) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  const { user: authUser, session } = data;

  // Database I/O on the dedicated DB client — after `signInWithPassword` the
  // auth client's instance would otherwise attach the user's JWT to REST
  // calls and silently lose the service-role context under RLS.
  const dbClient = getSupabaseDbAdmin();

  // `maybeSingle()` instead of `single()`: a missing profile row is a normal
  // lookup outcome (older users), not a transport/db error.
  const { data: profile, error: profileError } = await dbClient
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  let resolvedProfile = profile;

  // Self-heal fallback: users created previously without a profile (e.g.
  // directly in the Supabase dashboard) must not be locked out of login.
  // Create the row once from the verified auth data and continue.
  if (profileError || !resolvedProfile) {
    const { data: created, error: createError } = await dbClient
      .from('profiles')
      .insert({
        id: authUser.id,
        email: authUser.email ?? email,
        name: authUser.user_metadata?.name || 'Usuario',
        role: 'USER',
      })
      .select('*')
      .single();

    if (createError || !created) {
      console.error('[login] Failed to self-heal missing profile:', createError);
      throw ApiError.internal('Profile could not be created for the authenticated user');
    }

    console.warn('[login] Self-healed missing profile for auth user', authUser.id);
    resolvedProfile = created;
  }

  res.status(200).json({
    success: true,
    data: {
      user: resolvedProfile,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    },
  });
});

/**
 * GET /api/v1/auth/me
 *
 * `requireAuth` ran upstream (`req.user` populated); re-loads the profile
 * fresh from the database so the caller always sees current data.
 */
export const getMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const userId = req.user?.id;
  if (!userId) {
    throw ApiError.unauthorized('Authentication required');
  }

  const { data: profile, error } = await getSupabaseDbAdmin()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw ApiError.unauthorized('Profile not found');
  }

  res.status(200).json({ success: true, data: { user: profile } });
});
