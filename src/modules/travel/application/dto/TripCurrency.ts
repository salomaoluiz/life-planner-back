import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const IdSchema = z.string().min(1);
// BRL per unit with up to 6 places, greater than zero.
const RateSchema = z
  .string()
  .regex(/^\d{1,8}(\.\d{1,6})?$/)
  .refine((value) => Number(value) > 0);

export const GetTripCurrencySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetTripCurrencyInput = z.input<typeof GetTripCurrencySchema>;

// Spec 162 FR 2, 4: the API reads the account in finance (readable, currency, archived) and passes what it found.
export const MarkTripWalletSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  account: z.object({ archived: z.boolean(), currency: z.string().length(3), id: IdSchema }),
  id: IdSchema,
  userId: IdSchema,
});
export type MarkTripWalletInput = z.input<typeof MarkTripWalletSchema>;

export const UnmarkTripWalletSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  accountId: IdSchema,
  id: IdSchema,
});
export type UnmarkTripWalletInput = z.input<typeof UnmarkTripWalletSchema>;

export const SetTripWalletOpeningRateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  accountId: IdSchema,
  id: IdSchema,
  openingRate: RateSchema.nullable(),
});
export type SetTripWalletOpeningRateInput = z.input<typeof SetTripWalletOpeningRateSchema>;

export const SetTripCurrencyPlanSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  alertRate: RateSchema.nullable(),
  id: IdSchema,
  target: z.number().int().positive().max(2_000_000_000),
  userId: IdSchema,
});
export type SetTripCurrencyPlanInput = z.input<typeof SetTripCurrencyPlanSchema>;
