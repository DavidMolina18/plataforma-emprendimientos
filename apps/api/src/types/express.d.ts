import type { Tables } from '@plataforma/shared';

declare module 'express-serve-static-core' {
  interface Request {
    /** Authenticated user profile, attached by `requireAuth`. */
    user?: Tables<'profiles'>;
  }
}
