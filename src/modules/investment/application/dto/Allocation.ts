import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  AssetClassSchema,
  OwnerIdSchema,
} from '@investment/application/dto/InvestmentCommon';

// Spec 139 FR 9: R$ 10.000.000 in cents.
export const MAX_CONTRIBUTION_CENTS = 1_000_000_000;

// Spec 170 FR 22: optional limits, 1..10000 basis points or null.
const LimitBpSchema = z.number().int().min(1).max(10_000).nullable();
const MaxAssetsSchema = z.number().int().min(1).max(3);
const MinBlockSchema = z.number().int().min(0).max(MAX_CONTRIBUTION_CENTS);

export const GetAllocationSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: OwnerIdSchema,
});
export type GetAllocationInput = z.input<typeof GetAllocationSchema>;

export const SetAllocationTargetsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: OwnerIdSchema,
  targets: z
    .array(
      z.object({
        assetClass: AssetClassSchema,
        maxAssetInClassBp: LimitBpSchema.optional(),
        targetBp: z.number().int().min(1).max(10_000),
      }),
    )
    .max(5)
    .refine(
      (targets) => new Set(targets.map((target) => target.assetClass)).size === targets.length,
      {
        message: 'Duplicate class',
      },
    ),
});
export type SetAllocationTargetsInput = z.input<typeof SetAllocationTargetsSchema>;

export const SetContributionSettingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  maxAssetPortfolioBp: LimitBpSchema.optional(),
  maxAssets: MaxAssetsSchema,
  minBlockCents: MinBlockSchema,
  ownerId: OwnerIdSchema,
});
export type SetContributionSettingsInput = z.input<typeof SetContributionSettingsSchema>;

export const SimulateContributionSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  amountCents: z.number().int().min(1).max(MAX_CONTRIBUTION_CENTS),
  maxAssets: MaxAssetsSchema.optional(),
  minBlockCents: MinBlockSchema.optional(),
  ownerId: OwnerIdSchema,
});
export type SimulateContributionInput = z.input<typeof SimulateContributionSchema>;
