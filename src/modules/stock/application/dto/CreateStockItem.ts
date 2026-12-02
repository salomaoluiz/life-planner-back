import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  DescriptionSchema,
  OpenedShelfLifeDaysSchema,
  OptionalBarcodeSchema,
  OptionalBrandDescriptionSchema,
  OptionalBrandSchema,
  OptionalDaySchema,
  OptionalIdSchema,
  OptionalNotesSchema,
  OptionalTodaySchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  QuantitySchema,
  StepSchema,
  UnitSchema,
  WarnDaysSchema,
} from '@stock/application/dto/StockCommon';

const OptionalQuantitySchema = QuantitySchema.nullish().transform((value) => value ?? undefined);
const OptionalShelfLifeSchema = OpenedShelfLifeDaysSchema.nullish().transform(
  (value) => value ?? undefined,
);

const OptionalPriceSchema = z
  .number()
  .int()
  .min(0)
  .max(99_999_999)
  .nullish()
  .transform((value) => value ?? undefined);
const OptionalStepSchema = StepSchema.nullish().transform((value) => value ?? undefined);

export const CreateStockItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  // Spec 133 FR 3: the first brand of the item; without one the item gets the default "Sem marca" brand.
  brand: z
    .object({
      barcode: OptionalBarcodeSchema,
      description: OptionalBrandDescriptionSchema,
      estimatedUnitPriceCents: OptionalPriceSchema,
      name: OptionalBrandSchema,
    })
    .nullish()
    .transform((value) => value ?? undefined),
  categoryId: OptionalIdSchema,
  description: DescriptionSchema,
  expirationDate: OptionalDaySchema,
  idealQuantity: OptionalQuantitySchema,
  locationId: OptionalIdSchema,
  minQuantity: OptionalQuantitySchema,
  notes: OptionalNotesSchema,
  openedShelfLifeDays: OptionalShelfLifeSchema,
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
  purchaseDate: OptionalDaySchema,
  quantity: QuantitySchema.default(0),
  quickStep: OptionalStepSchema,
  shoppingListId: OptionalIdSchema,
  stockOnly: z.boolean().default(false),
  today: OptionalTodaySchema,
  unit: UnitSchema,
  userId: z.string().min(1),
  warnDaysClosed: WarnDaysSchema.default(7),
  warnDaysOpened: WarnDaysSchema.default(1),
});

export type CreateStockItemInput = z.input<typeof CreateStockItemSchema>;
