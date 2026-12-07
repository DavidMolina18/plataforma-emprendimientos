import { z } from 'zod';
import { updateBusinessSchema } from '@plataforma/shared';
import { openingHoursSchema } from './business.hours';

/** Extend at the API boundary so shared consumers and existing defaults are unchanged. */
export const updateBusinessWithHoursSchema = updateBusinessSchema.extend({
  opening_hours: openingHoursSchema.optional(),
});
export type UpdateBusinessWithHoursInput = z.infer<typeof updateBusinessWithHoursSchema>;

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

// Require a scalar decimal string before coercion: Number('') and arrays are not bounds.
const bound = (limit: number) => z.string().trim().min(1)
  .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/)
  .transform(Number)
  .pipe(z.number().min(-limit).max(limit));

export const mapBusinessesQuerySchema = z.object({
  minLng: bound(180),
  minLat: bound(90),
  maxLng: bound(180),
  maxLat: bound(90),
  categoryId: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().uuid().optional(),
  ),
  search: z.string().trim().transform((value) => value || undefined).optional(),
}).refine((bounds) => bounds.minLng <= bounds.maxLng, {
  path: ['maxLng'], message: 'maxLng must be greater than or equal to minLng',
}).refine((bounds) => bounds.minLat <= bounds.maxLat, {
  path: ['maxLat'], message: 'maxLat must be greater than or equal to minLat',
});

export type MapBusinessesQuery = z.infer<typeof mapBusinessesQuerySchema>;

export const nearbyBusinessesQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().positive().optional(),
  categoryId: z.string().uuid().optional(),
  search: z.string().optional(),
});

export type NearbyBusinessesQuery = z.infer<typeof nearbyBusinessesQuerySchema>;
