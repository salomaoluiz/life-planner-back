import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  UnitSchema,
} from '@stock/application/dto/StockCommon';

export const GetItemsStockSnapshotSchema = z.object({
  // Only the items of these owners come back; absent = no owner filter (the caller already trusts the ids).
  accessibleOwners: AccessibleOwnersSchema.optional(),
  itemIds: z.array(z.string().min(1)).max(500),
});
export const SetScheduledDemandsSchema = z.object({
  rows: z
    .array(
      z.object({
        dailyQuantity: z.number().min(0).max(1_000_000),
        itemId: z.string().min(1),
        sourceId: z.string().min(1),
        sourceType: z.literal('ROUTINE_TASK'),
        unit: UnitSchema,
        until: z.iso.date().nullable(),
      }),
    )
    .max(1000),
  sources: z
    .array(z.object({ sourceId: z.string().min(1), sourceType: z.literal('ROUTINE_TASK') }))
    .max(1000),
});
export const FindItemsByNameKeysSchema = z.object({
  names: z.array(z.string()).max(100),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
});

export type FindItemsByNameKeysInput = z.input<typeof FindItemsByNameKeysSchema>;
export type GetItemsStockSnapshotInput = z.input<typeof GetItemsStockSnapshotSchema>;
export type SetScheduledDemandsInput = z.input<typeof SetScheduledDemandsSchema>;
