import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load `apps/api/.env` for BOTH run modes:
// - tsx / dev:      src/config/env.ts  -> __dirname = apps/api/src/config
// - compiled / start: dist/config/env.js -> __dirname = apps/api/dist/config
// Resolving from the module location (not process.cwd()) makes this work
// regardless of the shell's working directory. A missing .env is a silent
// no-op; optional vars stay optional and lazy validation still applies.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * API-local environment schema, parsed once at boot (fail fast).
 *
 * Supabase variables are optional so the server can always boot and serve
 * `/health` without credentials; `supabase.ts` validates them lazily and
 * throws a descriptive error only when the admin client is actually used.
 *
 * SUPABASE_URL hardening: supabase-js builds every service route on top of
 * this base (`<base>/auth/v1/...`, `<base>/rest/v1/...`), so it MUST be the
 * project root URL. We trim whitespace, strip working-copy trailing slashes
 * (`https://ref.supabase.co/` -> `https://ref.supabase.co`) and reject any
 * URL that already contains a service path (e.g. `/rest/v1` copied from the
 * API settings page) — that mistake makes every call fail with
 * "Invalid path specified in request URL".
 */
const supabaseUrlSchema = z
  .string()
  .url()
  .transform((value) => value.trim().replace(/\/+$/, ''))
  .refine(
    (value) => {
      try {
        // A project root URL has an empty path ('' edge case) or just '/'.
      return ['', '/'].includes(new URL(value).pathname);
      } catch {
        return false;
      }
    },
    {
      message:
        'SUPABASE_URL must be the project root URL (e.g. https://xyz.supabase.co) with no path. ' +
        "Remove trailing paths like '/rest/v1' — supabase-js appends '/auth/v1' and '/rest/v1' itself.",
    },
  )
  .optional();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  SUPABASE_URL: supabaseUrlSchema,
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
});

export const env = envSchema.parse(process.env);

export type Env = z.infer<typeof envSchema>;
export const isDevelopment = env.NODE_ENV !== 'production';
