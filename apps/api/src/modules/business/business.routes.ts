import { Router } from 'express';
import { createBusinessSchema } from '@plataforma/shared';
import { requireAuth } from '../../middlewares/auth.middleware';
import { requireRole } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { uploadImages } from '../../middlewares/upload.middleware';
import {
  create,
  getAllApproved,
  getBySlug,
  updateStatus,
  uploadBusinessImages,
} from './business.controller';
import {
  businessIdParamsSchema,
  listBusinessesQuerySchema,
  updateBusinessStatusSchema,
} from './business.validation';

// Mounted at /api/v1/businesses; no prefix here so routes stay portable.
export const businessRouter = Router();

businessRouter.get('/', validate(listBusinessesQuerySchema, 'query'), getAllApproved);
businessRouter.get('/:slug', getBySlug);
businessRouter.post('/', requireAuth, validate(createBusinessSchema), create);
// POST '/upload' is unambiguous: '/:slug' is GET-only, so a POST to
// '/upload' cannot be captured by the GET detail route.
businessRouter.post('/upload', requireAuth, uploadImages, uploadBusinessImages);
businessRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  validate(businessIdParamsSchema, 'params'),
  validate(updateBusinessStatusSchema),
  updateStatus,
);
