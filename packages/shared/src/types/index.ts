import type { z } from 'zod';
import { loginSchema, registerSchema } from '../schemas/auth.schema';
import { createBusinessSchema } from '../schemas/business.schema';

export type LoginInput = z.infer<typeof loginSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
