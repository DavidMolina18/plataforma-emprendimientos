import { z } from 'zod';

/** Explicit status queries are reserved for authenticated administrators. */
export const adminBusinessesQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
});

/**
 * GET /api/v1/businesses query params. Empty string is normalized away so
 * `?categoryId=` behaves the same as omitting the parameter.
 */
export const listBusinessesQuerySchema = z.object({
  categoryId: z.preprocess(
    (value) => (value === '' || value == null ? undefined : value),
    z.string().uuid().optional(),
  ),
});

/**
 * PATCH /api/v1/businesses/:id/status body. Admin transitions may only land
 * on APPROVED or REJECTED; sending PENDING back is a validation error.
 */
export const updateBusinessStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
});

/** Path params for business detail/admin routes. */
export const businessIdParamsSchema = z.object({
  id: z.string().uuid(),
});
