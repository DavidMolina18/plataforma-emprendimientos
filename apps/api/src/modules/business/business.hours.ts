import type { Database } from '@plataforma/shared';
import { z } from 'zod';

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);
const slotSchema = z.object({ open: timeSchema, close: timeSchema })
  .refine((slot) => slot.open !== slot.close, {
    path: ['close'], message: 'Opening and closing times must differ',
  });
const daySchema = z.array(slotSchema).max(2).optional();

/** No chronological ordering rule: overnight and overlapping slots are valid. */
export const openingHoursSchema = z.object({
  mon: daySchema,
  tue: daySchema,
  wed: daySchema,
  thu: daySchema,
  fri: daySchema,
  sat: daySchema,
  sun: daySchema,
}).nullable();

export type OpeningHours = z.infer<typeof openingHoursSchema>;
export const updateOpeningHoursSchema = z.object({ opening_hours: openingHoursSchema });

type BusinessTable = Database['public']['Tables']['businesses'];

/** API-local contract for the user-reported column; shared generation is unchanged. */
export type HoursDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables'> & {
    Tables: Omit<Database['public']['Tables'], 'businesses'> & {
      businesses: Omit<BusinessTable, 'Row' | 'Insert' | 'Update'> & {
        Row: BusinessTable['Row'] & { opening_hours: OpeningHours };
        Insert: BusinessTable['Insert'] & { opening_hours?: OpeningHours };
        Update: BusinessTable['Update'] & { opening_hours?: OpeningHours };
      };
    };
  };
};
