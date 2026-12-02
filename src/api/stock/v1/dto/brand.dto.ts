import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { StockItemApiSchema } from '@api/stock/v1/dto/stock.dto';
import { StockUnits } from '@stock/domain/entity/StockEntity';

const DayApiSchema = z.iso.date();
const NameApiSchema = z.string().trim().min(1).max(60);
const DescriptionApiSchema = z.string().trim().max(60);
const PriceApiSchema = z.number().int().min(0).max(99_999_999);
const QuantityApiSchema = z.number().min(0);

export const CreateBrandApiSchema = z
  .object({
    barcode: z.string().trim().max(64).nullish(),
    description: DescriptionApiSchema.nullish(),
    estimatedUnitPriceCents: PriceApiSchema.nullish(),
    name: NameApiSchema,
  })
  .strict();
export const UpdateBrandApiSchema = z
  .object({
    addBarcodes: z.array(z.string().trim().min(1).max(64)).max(20),
    archived: z.boolean(),
    description: DescriptionApiSchema.nullable(),
    estimatedUnitPriceCents: PriceApiSchema.nullable(),
    name: NameApiSchema,
    notes: z.string().max(1000).nullable(),
    removeBarcodes: z.array(z.string().trim().min(1).max(64)).max(20),
  })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one field is required',
  });
export const MergeItemsApiSchema = z
  .object({
    idealQuantity: QuantityApiSchema.nullable().optional(),
    minQuantity: QuantityApiSchema.nullable().optional(),
    name: z.string().trim().min(1).max(100).optional(),
    sourceItemIds: z.array(z.uuid()).min(1).max(20),
  })
  .strict();
export const SplitBrandApiSchema = z
  .object({ name: z.string().trim().min(1).max(100).optional() })
  .strict();
export const GroupQuerySchema = z.object({ ownerId: z.uuid() });
export const DayQueryApiSchema = z.object({ today: DayApiSchema.optional() });

const PricePointApiSchema = z.object({ date: DayApiSchema, unitPriceCents: z.number().int() });
export const BrandPricesApiSchema = z.object({
  brands: z.array(
    z.object({
      brandId: z.uuid(),
      cheapest: z.boolean(),
      lastPurchaseDate: DayApiSchema.nullable(),
      markets: z.array(
        z.object({
          latest: PricePointApiSchema,
          marketId: z.uuid(),
          marketName: z.string(),
          series: z.array(PricePointApiSchema),
        }),
      ),
      series: z.array(PricePointApiSchema),
    }),
  ),
});
export const GroupSuggestionsApiSchema = z.object({
  groups: z.array(
    z.object({
      idealQuantity: z.number().nullable(),
      items: z.array(
        z.object({
          id: z.uuid(),
          idealQuantity: z.number().nullable(),
          minQuantity: z.number().nullable(),
          name: z.string(),
          quantity: z.number(),
          unit: z.enum(StockUnits),
        }),
      ),
      key: z.string(),
      minQuantity: z.number().nullable(),
      suggestedName: z.string(),
      sumIdealQuantity: z.number().nullable(),
      sumMinQuantity: z.number().nullable(),
    }),
  ),
});
export const SplitResultApiSchema = z.object({
  created: StockItemApiSchema,
  source: StockItemApiSchema,
});

export type CreateBrandApiInput = z.infer<typeof CreateBrandApiSchema>;
export type MergeItemsApiInput = z.infer<typeof MergeItemsApiSchema>;
export type SplitBrandApiInput = z.infer<typeof SplitBrandApiSchema>;
export type UpdateBrandApiInput = z.infer<typeof UpdateBrandApiSchema>;

export class BrandPricesOutput extends createZodDto(BrandPricesApiSchema) {}
export class CreateBrandBody extends createZodDto(CreateBrandApiSchema) {}
export class GroupSuggestionsOutput extends createZodDto(GroupSuggestionsApiSchema) {}
export class MergeItemsBody extends createZodDto(MergeItemsApiSchema) {}
export class SplitBrandBody extends createZodDto(SplitBrandApiSchema) {}
export class SplitResultOutput extends createZodDto(SplitResultApiSchema) {}
export class UpdateBrandBody extends createZodDto(UpdateBrandApiSchema) {}
