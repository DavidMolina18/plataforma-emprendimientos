import { Router } from 'express';
import { createDrop, createDropSchema, deleteDrop, dropParamsSchema, requireDropOwner } from './business.drops';
import { createBusinessSchema, updateBusinessSchema } from '@plataforma/shared';
import { requireAuth } from '../../middlewares/auth.middleware';
import { requireRole } from '../../middlewares/role.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { uploadImages } from '../../middlewares/upload.middleware';
import { analyticsNoStore, createClickLimiter, getBusinessAnalytics, recordWhatsappClick } from './business.analytics';
import { deleteGallery, galleryImageParams, requireGalleryOwner, uploadGallery, uploadGalleryMultipart } from './business.gallery';
import {
  create,
  getAllApproved,
  getByStatus,
  getBySlug,
  getMyBusiness,
  getMap,
  getNearby,
  updateMyBusiness,
  updateById,
  updateStatus,
  uploadBusinessImages,
} from './business.controller';
import {
  businessIdParamsSchema,
  adminBusinessesQuerySchema,
  listBusinessesQuerySchema,
  mapBusinessesQuerySchema,
  nearbyBusinessesQuerySchema,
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
businessRouter.get('/me/analytics', analyticsNoStore, requireAuth, getBusinessAnalytics);
businessRouter.patch('/me', requireAuth, validate(updateBusinessSchema), updateMyBusiness);
businessRouter.patch('/:id', requireAuth, validate(businessIdParamsSchema, 'params'), validate(updateBusinessSchema), updateById);
businessRouter.post('/:id/drops', requireAuth, validate(businessIdParamsSchema, 'params'), validate(createDropSchema), requireDropOwner, createDrop);
businessRouter.delete('/:id/drops/:dropId', requireAuth, validate(dropParamsSchema, 'params'), requireDropOwner, deleteDrop);
businessRouter.post('/:id/click-whatsapp', createClickLimiter(), validate(businessIdParamsSchema, 'params'), recordWhatsappClick);
businessRouter.post('/:id/gallery', requireAuth, validate(businessIdParamsSchema, 'params'), requireGalleryOwner, uploadGalleryMultipart, uploadGallery);
businessRouter.delete('/:id/gallery/:imageId', requireAuth, validate(galleryImageParams, 'params'), requireGalleryOwner, deleteGallery);
businessRouter.get('/map', validate(mapBusinessesQuerySchema, 'query'), getMap);
businessRouter.get('/nearby', validate(nearbyBusinessesQuerySchema, 'query'), getNearby);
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
