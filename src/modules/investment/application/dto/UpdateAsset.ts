import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  AssetClassSchema,
  AssetStatusSchema,
  CurrencySchema,
  IdSchema,
  NameSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  ScoreSchema,
  TickerSchema,
} from '@investment/application/dto/InvestmentCommon';
import { SECTOR_MAX } from '@investment/domain/service/SectorLabels';

const EDITABLE_FIELDS = [
  'assetClass',
  'currency',
  'name',
  'owner',
  'ownerId',
  'score',
  'sector',
  'sectorAuto',
  'status',
  'ticker',
] as const;

export const UpdateAssetSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    assetClass: AssetClassSchema.optional(),
    currency: CurrencySchema.optional(),
    id: IdSchema,
    name: NameSchema.optional(),
    owner: OwnerTypeSchema.optional(),
    ownerId: OwnerIdSchema.optional(),
    score: ScoreSchema.nullable().optional(),
    // Spec 170 FR 25: a string is the manual sector, null clears it; `sectorAuto` goes back to the automatic one.
    sector: z.string().trim().min(1).max(SECTOR_MAX).nullable().optional(),
    sectorAuto: z.literal(true).optional(),
    status: AssetStatusSchema.optional(),
    ticker: TickerSchema.nullable().optional(),
  })
  .refine((input) => EDITABLE_FIELDS.some((field) => input[field] !== undefined), {
    message: 'At least one field is required',
  })
  .refine((input) => !(input.sector !== undefined && input.sectorAuto), {
    message: 'sector and sectorAuto cannot be sent together',
    path: ['sectorAuto'],
  })
  .refine((input) => (input.owner === undefined) === (input.ownerId === undefined), {
    message: 'owner and ownerId must be sent together',
  });

export type UpdateAssetInput = z.input<typeof UpdateAssetSchema>;
