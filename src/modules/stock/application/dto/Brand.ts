import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  OptionalBarcodeSchema,
  OptionalBrandDescriptionSchema,
  OptionalTodaySchema,
  QuantitySchema,
} from '@stock/application/dto/StockCommon';

const MAX_PRICE_CENTS = 99_999_999;
const NameSchema = z.string().trim().min(1).max(60);
const DescriptionSchema = z.string().trim().max(60);
const PriceSchema = z.number().int().min(0).max(MAX_PRICE_CENTS);
const NotesSchema = z.string().max(1000);
const base = { accessibleOwners: AccessibleOwnersSchema, userId: z.string().min(1) };

export const CreateBrandSchema = z.object({
  ...base,
  barcode: OptionalBarcodeSchema,
  description: OptionalBrandDescriptionSchema,
  estimatedUnitPriceCents: PriceSchema.nullish().transform((value) => value ?? undefined),
  itemId: z.string().min(1),
  name: NameSchema,
  today: OptionalTodaySchema,
});
export type CreateBrandInput = z.input<typeof CreateBrandSchema>;

// `undefined` = unchanged, `null` / '' = clear.
export const UpdateBrandSchema = z
  .object({
    ...base,
    addBarcodes: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    archived: z.boolean().optional(),
    brandId: z.string().min(1),
    description: DescriptionSchema.nullable()
      .optional()
      .transform((value) => (value === '' ? null : value)),
    estimatedUnitPriceCents: PriceSchema.nullable().optional(),
    itemId: z.string().min(1),
    name: NameSchema.optional(),
    notes: NotesSchema.nullable().optional(),
    removeBarcodes: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    today: OptionalTodaySchema,
  })
  .refine(
    (value) =>
      [
        value.addBarcodes,
        value.archived,
        value.description,
        value.estimatedUnitPriceCents,
        value.name,
        value.notes,
        value.removeBarcodes,
      ].some((field) => field !== undefined),
    { message: 'At least one field is required' },
  );
export type UpdateBrandInput = z.input<typeof UpdateBrandSchema>;

export const DeleteBrandSchema = z.object({
  ...base,
  brandId: z.string().min(1),
  itemId: z.string().min(1),
  today: OptionalTodaySchema,
});
export type DeleteBrandInput = z.input<typeof DeleteBrandSchema>;

export const GetBrandPricesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  itemId: z.string().min(1),
  today: OptionalTodaySchema,
});
export type GetBrandPricesInput = z.input<typeof GetBrandPricesSchema>;

export const MergeStockItemsSchema = z.object({
  ...base,
  idealQuantity: QuantitySchema.nullable().optional(),
  minQuantity: QuantitySchema.nullable().optional(),
  name: z.string().trim().min(1).max(100).optional(),
  sourceItemIds: z.array(z.string().min(1)).min(1).max(20),
  targetItemId: z.string().min(1),
  today: OptionalTodaySchema,
});
export type MergeStockItemsInput = z.input<typeof MergeStockItemsSchema>;

export const SplitStockBrandSchema = z.object({
  ...base,
  brandId: z.string().min(1),
  itemId: z.string().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  today: OptionalTodaySchema,
});
export type SplitStockBrandInput = z.input<typeof SplitStockBrandSchema>;

export const GetGroupSuggestionsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: z.string().min(1),
});
export type GetGroupSuggestionsInput = z.input<typeof GetGroupSuggestionsSchema>;

export const DismissGroupSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  key: z.string().regex(/^[a-f0-9]{32}$/),
  ownerId: z.string().min(1),
});
export type DismissGroupInput = z.input<typeof DismissGroupSchema>;
