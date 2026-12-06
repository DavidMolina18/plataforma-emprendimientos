import { z } from 'zod';

export const favoriteBusinessParamsSchema = z.object({
  businessId: z.string().uuid(),
});
