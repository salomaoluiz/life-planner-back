import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);

// Spec 181: the Home card read. The user's clock is resolved by the API layer; `ownerIds` narrows the readable owners (the
// viewer and the families), absent = every readable, non-archived owner.
export const HomeQuerySchema = z.strictObject({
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
  now: z.date().optional(),
  ownerIds: z.array(IdSchema).optional(),
  userId: IdSchema,
});
export type HomeQueryInput = z.input<typeof HomeQuerySchema>;
