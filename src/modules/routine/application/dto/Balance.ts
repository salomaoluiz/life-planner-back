import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);

// Spec 176: the family balance of one Monday-Sunday week. Names are the member display names (never e-mails).
export const BalanceQuerySchema = z.strictObject({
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
  familyId: IdSchema,
  members: z.array(z.object({ name: z.string(), userId: IdSchema })),
  userId: IdSchema,
  week: z.iso.date().optional(),
});
export type BalanceQueryInput = z.input<typeof BalanceQuerySchema>;
