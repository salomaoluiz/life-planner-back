import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);

// Spec 178: the week grid read. The member ids per selected family come from the API layer (accepted members only).
export const WeekQuerySchema = z.strictObject({
  accessibleOwners: z.array(
    z.object({
      archived: z.boolean().optional(),
      owner: z.enum(OwnerType),
      ownerId: IdSchema,
    }),
  ),
  clock: z.object({
    minutes: z.number().int().min(0).max(1439),
    today: z.iso.date(),
  }),
  memberIdsByFamily: z.custom<Map<string, string[]>>((value) => value instanceof Map),
  now: z.date().optional(),
  ownerId: IdSchema.optional(),
  userId: IdSchema,
  week: z.iso.date().optional(),
});
export type WeekQueryInput = z.input<typeof WeekQuerySchema>;
