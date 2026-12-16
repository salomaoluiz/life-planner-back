import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { MAX_BUDGET_AMOUNT, TripSavingsSourceKind } from '@travel/domain/enum';

const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const IdSchema = z.string().min(1);

export const GetTripSavingsGoalSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetTripSavingsGoalInput = z.input<typeof GetTripSavingsGoalSchema>;

// Spec 161 FR 2-6, section 4: the API passes what finance and investment know about the chosen sources
// (`sourceInfo`: owner, archived) and whether the trip has a budget.
export const SetTripSavingsGoalSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  deadline: z.iso.date(),
  followBudget: z.boolean(),
  hasBudget: z.boolean(),
  id: IdSchema,
  sourceInfo: z.array(
    z.object({
      archived: z.boolean(),
      id: IdSchema,
      kind: z.enum(TripSavingsSourceKind),
      owner: z.enum(OwnerType),
      ownerId: z.string().min(1),
    }),
  ),
  sources: z.array(
    z.object({
      accountId: IdSchema.optional(),
      assetId: IdSchema.optional(),
      capAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable().default(null),
      kind: z.enum(TripSavingsSourceKind),
    }),
  ),
  targetAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable().default(null),
  userId: IdSchema,
});
export type SetTripSavingsGoalInput = z.input<typeof SetTripSavingsGoalSchema>;

export const SetTripSavingsTransferSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  // What finance says about the series; `undefined` when it does not exist or cannot be read.
  series: z
    .object({
      ended: z.boolean(),
      isTransfer: z.boolean(),
      toAccountId: z.string().nullable(),
    })
    .optional(),
});
export type SetTripSavingsTransferInput = z.input<typeof SetTripSavingsTransferSchema>;
