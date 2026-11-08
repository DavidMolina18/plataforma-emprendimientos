import type { Request, RequestHandler, Response } from 'express';
import type { Enums } from '@plataforma/shared';
import { ApiError } from '../utils/api-error';

/**
 * Require the authenticated user to hold one of the given roles.
 *
 * Usage: `requireRole('ADMIN')` or `requireRole('ADMIN', 'ENTERPRISE_OWNER')`.
 * Must be chained after `requireAuth`.
 */
export const requireRole =
  (...allowedRoles: Enums<'user_role'>[]): RequestHandler =>
  (req: Request, res: Response, next): void => {
    if (!req.user) {
      next(ApiError.unauthorized('Authentication required'));
      return;
    }

    if (!req.user.role || !allowedRoles.includes(req.user.role)) {
      next(
        ApiError.forbidden(
          `Access denied. Allowed roles: ${allowedRoles.join(', ') || 'none'}`,
        ),
      );
      return;
    }

    next();
  };
