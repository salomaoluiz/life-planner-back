import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { InvestmentAssetClass } from '@investment/domain/enum';

const AssetClassApiSchema = z.enum(InvestmentAssetClass);
const QuotesApiSchema = z.strictObject({ asOf: z.iso.datetime().nullable(), stale: z.boolean() });
const SettingsApiSchema = z.strictObject({
  maxAssetPortfolioBp: z.number().int().nullable(),
  maxAssets: z.number().int(),
  minBlockCents: z.number().int(),
});

// Spec 139 section 7. Money in cents, percentages in basis points, ids UUIDs.
export const AllocationQuerySchema = z.object({ ownerId: z.uuid() });
export const SetAllocationTargetsBodySchema = z.strictObject({
  ownerId: z.uuid(),
  targets: z.array(
    z.strictObject({
      assetClass: AssetClassApiSchema,
      maxAssetInClassBp: z.number().nullable().optional(),
      targetBp: z.number(),
    }),
  ),
});
export const SetContributionSettingsBodySchema = z.strictObject({
  maxAssetPortfolioBp: z.number().nullable().optional(),
  maxAssets: z.number(),
  minBlockCents: z.number(),
  ownerId: z.uuid(),
});
export const SimulateContributionBodySchema = z.strictObject({
  amountCents: z.number(),
  maxAssets: z.number().optional(),
  minBlockCents: z.number().optional(),
  ownerId: z.uuid(),
});

export const AllocationApiSchema = z.strictObject({
  assets: z.array(
    z.strictObject({
      assetClass: AssetClassApiSchema,
      assetId: z.uuid(),
      currency: z.string(),
      currentInClassBp: z.number().int(),
      effectiveScore: z.number().int(),
      idealInClassBp: z.number().int(),
      name: z.string(),
      score: z.number().int().nullable(),
      ticker: z.string().nullable(),
      valueCents: z.number().int(),
    }),
  ),
  classes: z.array(
    z.strictObject({
      assetClass: AssetClassApiSchema,
      currentBp: z.number().int().nullable(),
      gapCents: z.number().int().nullable(),
      maxAssetInClassBp: z.number().int().nullable(),
      status: z.enum(['ABOVE', 'BELOW', 'NO_TARGET', 'ON_TARGET']),
      targetBp: z.number().int().nullable(),
      valueCents: z.number().int(),
    }),
  ),
  outsideCents: z.number().int(),
  ownerId: z.uuid(),
  quotes: QuotesApiSchema,
  referenceTotalCents: z.number().int(),
  settings: SettingsApiSchema,
});
export const ContributionApiSchema = z.strictObject({
  after: z.array(
    z.strictObject({
      afterBp: z.number().int(),
      assetClass: AssetClassApiSchema,
      currentBp: z.number().int(),
      targetBp: z.number().int(),
    }),
  ),
  amountCents: z.number().int(),
  blocks: z.array(
    z.strictObject({
      amountCents: z.number().int(),
      amountUsd: z.string().optional(),
      assetClass: AssetClassApiSchema,
      assetId: z.uuid().optional(),
      fxRate: z.string().optional(),
      kind: z.enum(['ASSET', 'CLASS']),
      name: z.string().optional(),
      reason: z.strictObject({
        assetGapCents: z.number().int().optional(),
        classCurrentBp: z.number().int(),
        classTargetBp: z.number().int(),
      }),
      score: z.number().int().optional(),
      ticker: z.string().nullable().optional(),
      unitPrice: z
        .strictObject({
          asOf: z.string().nullable(),
          currency: z.string(),
          value: z.string(),
        })
        .optional(),
    }),
  ),
  notices: z.array(
    z.union([
      z.strictObject({
        assetClass: AssetClassApiSchema,
        code: z.literal('CLASS_WITHOUT_ELIGIBLE_ASSET'),
      }),
      z.strictObject({ code: z.literal('NO_ELIGIBLE_TARGET') }),
    ]),
  ),
  quotes: QuotesApiSchema,
});

export type AllocationOutputType = z.infer<typeof AllocationApiSchema>;
export type ContributionOutputType = z.infer<typeof ContributionApiSchema>;
export type SettingsOutputType = z.infer<typeof SettingsApiSchema>;

export class AllocationOutput extends createZodDto(AllocationApiSchema) {}
export class ContributionOutput extends createZodDto(ContributionApiSchema) {}
export class SettingsOutput extends createZodDto(SettingsApiSchema) {}
