import { Router } from 'express';
import { createBusinessSchema } from '@plataforma/shared';
import { requireAuth } from '../../middlewares/auth.middleware';
import { requireRole } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { uploadImages } from '../../middlewares/upload.middleware';
import {
  create,
  getAllApproved,
  getByStatus,
  getBySlug,
  getMyBusiness,
  updateMyBusiness,
  updateStatus,
  uploadBusinessImages,
} from './business.controller';
import {
  businessIdParamsSchema,
  adminBusinessesQuerySchema,
  listBusinessesQuerySchema,
  updateBusinessStatusSchema,
} from './business.validation';

// Mounted at /api/v1/businesses; no prefix here so routes stay portable.
export const businessRouter = Router();

businessRouter.get(
  '/',
  (req, res, next) => {
    if (!Object.prototype.hasOwnProperty.call(req.query, 'status')) {
      next('route');
      return;
    }
    // Even APPROVED and malformed explicit statuses require authorization.
    res.set('Cache-Control', 'private, no-store');
    res.vary('Authorization');
    next();
  },
  requireAuth,
  requireRole('ADMIN'),
  validate(adminBusinessesQuerySchema, 'query'),
  getByStatus,
);
businessRouter.get('/', validate(listBusinessesQuerySchema, 'query'), getAllApproved);
businessRouter.get('/me', requireAuth, getMyBusiness);
businessRouter.patch('/me', requireAuth, updateMyBusiness);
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
