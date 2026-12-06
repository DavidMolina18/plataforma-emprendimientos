import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { listFavorites, toggleFavorite } from './favorites.controller';
import { favoriteBusinessParamsSchema } from './favorites.validation';

export const favoritesRouter = Router();
favoritesRouter.get('/', requireAuth, listFavorites);
favoritesRouter.post(
  '/:businessId/toggle',
  requireAuth,
  validate(favoriteBusinessParamsSchema, 'params'),
  toggleFavorite,
);
