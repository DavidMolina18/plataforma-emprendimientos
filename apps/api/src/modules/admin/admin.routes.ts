import { Router } from 'express';
import { adminController } from './admin.controller';

export const adminRouter = Router();

adminRouter.get('/ping', adminController.ping);
