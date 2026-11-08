import { Router } from 'express';
import { loginSchema, registerSchema } from '@plataforma/shared';
import { requireAuth } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { getMe, login, register } from './auth.controller';

export const authRouter = Router();

authRouter.post('/register', validate(registerSchema), register);
authRouter.post('/login', validate(loginSchema), login);
authRouter.get('/me', requireAuth, getMe);
