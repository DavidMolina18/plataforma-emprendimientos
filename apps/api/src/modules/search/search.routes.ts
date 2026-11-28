import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware';
import { search } from './search.controller';
import { searchQuerySchema } from './search.validation';

// Mounted independently of business detail routes at /api/v1/search.
export const searchRouter = Router();
searchRouter.get('/', validate(searchQuerySchema, 'query'), search);
