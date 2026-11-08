import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@plataforma/shared';
import { env } from './env';

type SupabaseAdminClient = SupabaseClient<Database>;

let supabaseAuthAdmin: SupabaseAdminClient | null = null;
let supabaseDbAdmin: SupabaseAdminClient | null = null;

export const isSupabaseConfigured = Boolean(
  env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY,
);

/**
 * Lazily create and return the Supabase admin client used for the AUTH
 * lifecycle (`supabase.auth.*`).
 *
 * WHY TWO CLIENTS (server-side gotcha, see below) — this instance may hold
 * an in-memory auth session after calls like `signInWithPassword`; it is
 * therefore never used for REST/Storage I/O.
 *
 * WHY TWO CLIENTS — supabase-js attaches the signed-in user's JWT to every
 * subsequent REST call made through the same client instance once a
 * session-creating auth call runs (`signInWithPassword`, etc.). On a
 * backend with RLS enabled, the profile lookup after password sign-in
 * silently loses the service-role context: reads return zero rows and
 * writes are RLS-denied, which surfaced as "Profile not found" on login.
 * Splitting the auth lifecycle (this instance) from database/storage I/O
 * (`getSupabaseDbAdmin`) guarantees the REST client always keeps the
 * service-role context because auth methods are never invoked on it.
 *
 * Typed against the generated `Database` types so queries, inserts and
 * responses are fully checked at compile time. Throws a descriptive error
 * when the required environment variables are missing. This keeps the API
 * able to boot (and expose `/health`) even without Supabase credentials
 * configured.
 */
export function getSupabaseAuthAdmin(): SupabaseAdminClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured to use the Supabase admin client. ' +
        'Set them in apps/api/.env (see apps/api/.env.example).',
    );
  }

  if (!supabaseAuthAdmin) {
    supabaseAuthAdmin = createClient<Database>(
      env.SUPABASE_URL.replace(/\/+$/, ''),
      env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
  }

  return supabaseAuthAdmin;
}

/**
 * Lazily create and return the Supabase admin client used for DATABASE and
 * STORAGE I/O (`supabase.from(...)`, `.rpc(...)`, `.storage...`).
 *
 * This instance must NEVER be used for auth lifecycle calls — see the
 * rationale documented on `getSupabaseAuthAdmin`.
 */
export function getSupabaseDbAdmin(): SupabaseAdminClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured to use the Supabase admin client. ' +
        'Set them in apps/api/.env (see apps/api/.env.example).',
    );
  }

  if (!supabaseDbAdmin) {
    supabaseDbAdmin = createClient<Database>(
      env.SUPABASE_URL.replace(/\/+$/, ''),
      env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
  }

  return supabaseDbAdmin;
}

export type { SupabaseClient, Database };
