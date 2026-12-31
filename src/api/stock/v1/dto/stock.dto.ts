import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { FrequencyApiSchema } from '@api/routine/v1/dto/routine.dto';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  CatalogNameSchema,
  DescriptionSchema,
  OpenedShelfLifeDaysSchema,
  PositiveQuantitySchema,
  QuantitySchema,
  StepSchema as StepApiSchema,
  WarnDaysSchema,
} from '@stock/application/dto/StockCommon';
import { StockCatalogStatus } from '@stock/domain/entity/StockCategoryEntity';
import { StockUnits } from '@stock/domain/entity/StockEntity';
import { StockMovementReasons, StockMovementTypes } from '@stock/domain/entity/StockMovementEntity';

// Plain strings (no transforms) so Swagger can describe them; the use cases convert to Date.
const DayApiSchema = z.iso.date();
const BarcodeApiSchema = z.string().trim().max(64);
const BrandNameApiSchema = z.string().trim().min(1).max(60);
const BrandDescriptionApiSchema = z.string().trim().max(60);
const NewBrandApiSchema = z
  .object({
    barcode: BarcodeApiSchema.nullish(),
    description: BrandDescriptionApiSchema.nullish(),
    estimatedUnitPriceCents: z.number().int().min(0).max(99_999_999).nullish(),
    name: BrandNameApiSchema,
  })
  .strict();
const PriceApiSchema = z.number().int().min(1).max(99_999_999);
const NotesApiSchema = z.string().max(1000);
const OwnerTypeApiSchema = z.enum(OwnerType);
const StockUnitApiSchema = z.enum(StockUnits);
const LotStatusSchema = z.enum(['EXPIRED', 'EXPIRING', 'NONE', 'OK']);

export const CreateStockItemApiSchema = z
  .object({
    // Spec 133 FR 3: the first brand; without one the item gets the default "Sem marca" brand.
    brand: NewBrandApiSchema.nullish(),
    categoryId: z.uuid().nullish(),
    description: DescriptionSchema,
    expirationDate: DayApiSchema.nullish(),
    idealQuantity: QuantitySchema.nullish(),
    locationId: z.uuid().nullish(),
    minQuantity: QuantitySchema.nullish(),
    notes: NotesApiSchema.nullish(),
    openedShelfLifeDays: OpenedShelfLifeDaysSchema.nullish(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    purchaseDate: DayApiSchema.nullish(),
    quantity: QuantitySchema.optional(),
    quickStep: StepApiSchema.nullish(),
    shoppingListId: z.uuid().nullish(),
    stockOnly: z.boolean().optional(),
    unit: StockUnitApiSchema,
    warnDaysClosed: WarnDaysSchema.optional(),
    warnDaysOpened: WarnDaysSchema.optional(),
  })
  .strict();

// PATCH: `.partial().strict()` rejects unknown keys (quantity and lot dates are NOT editable here); `null` clears
// optionals only.
export const UpdateStockItemApiSchema = z
  .object({
    categoryId: z.uuid().nullable(),
    description: DescriptionSchema,
    idealQuantity: QuantitySchema.nullable(),
    locationId: z.uuid().nullable(),
    minQuantity: QuantitySchema.nullable(),
    notes: NotesApiSchema.nullable(),
    openedShelfLifeDays: OpenedShelfLifeDaysSchema.nullable(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    quickStep: StepApiSchema.nullable(),
    shoppingListId: z.uuid().nullable(),
    stockOnly: z.boolean(),
    unit: StockUnitApiSchema,
    warnDaysClosed: WarnDaysSchema,
    warnDaysOpened: WarnDaysSchema,
  })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one field is required',
  })
  .refine((value) => (value.owner === undefined) === (value.ownerId === undefined), {
    message: 'owner and ownerId must be sent together',
  });

// Spec 117 FR 25: optional on every body; `expiredLots` on a non-CONSUME movement is a 422 of the use case.
const QuickFields = {
  expiredLots: z.enum(['DISCARD_THEN_VALID', 'EXPIRED_FIRST', 'VALID_ONLY']).optional(),
  gestureId: z.uuid().optional(),
};
// Spec 117 FR 21: the client-generated key of a write; optional for 116 clients.
export const IdempotencyKeySchema = z.uuid().optional();
const MovementBase = {
  lotId: z.uuid().nullish(),
  note: z.string().trim().max(200).nullish(),
  today: DayApiSchema.optional(),
};

export const CreateStockMovementApiSchema = z.discriminatedUnion('type', [
  z
    .object({
      ...QuickFields,
      // Spec 133 FR 13: an existing brand, or a new one created in the same request.
      brandId: z.uuid().optional(),
      currency: z.enum(['BRL', 'EUR', 'USD']).optional(),
      expirationDate: DayApiSchema.nullish(),
      newBrand: NewBrandApiSchema.optional(),
      note: MovementBase.note,
      purchaseDate: DayApiSchema.nullish(),
      quantity: PositiveQuantitySchema,
      reason: z.enum([StockMovementReasons.PURCHASE, StockMovementReasons.MANUAL]).optional(),
      target: z.literal('LATEST_CLOSED').optional(),
      today: MovementBase.today,
      type: z.literal(StockMovementTypes.ENTRY),
      unitPriceCents: PriceApiSchema.optional(),
    })
    .strict(),
  z
    .object({
      ...MovementBase,
      ...QuickFields,
      quantity: PositiveQuantitySchema,
      type: z.literal(StockMovementTypes.CONSUME),
    })
    .strict(),
  z
    .object({
      ...MovementBase,
      ...QuickFields,
      quantity: PositiveQuantitySchema.optional(),
      type: z.literal(StockMovementTypes.OPEN),
    })
    .strict(),
  z
    .object({
      ...QuickFields,
      lotId: z.uuid(),
      note: MovementBase.note,
      quantity: PositiveQuantitySchema.optional(),
      reason: z.enum([
        StockMovementReasons.EXPIRED,
        StockMovementReasons.SPOILED,
        StockMovementReasons.OTHER,
      ]),
      today: MovementBase.today,
      type: z.literal(StockMovementTypes.DISCARD),
    })
    .strict(),
  z
    .object({
      ...MovementBase,
      ...QuickFields,
      countedQuantity: QuantitySchema,
      type: z.literal(StockMovementTypes.ADJUST),
    })
    .strict(),
]);

const CategoryRefSchema = z.object({
  archived: z.boolean(),
  id: z.uuid(),
  name: z.string(),
  path: z.string(),
});
const LocationRefSchema = z.object({
  archived: z.boolean(),
  id: z.uuid(),
  name: z.string(),
  parentId: z.uuid().nullable(),
  path: z.string(),
});

export const StockLotApiSchema = z.object({
  brandId: z.uuid(),
  currency: z.string().nullable(),
  effectiveExpiration: DayApiSchema.nullable(),
  expirationDate: DayApiSchema.nullable(),
  expirationStatus: LotStatusSchema,
  id: z.uuid(),
  leftoverDismissed: z.boolean(),
  leftoverQuantity: z.number().nullable(),
  openedAt: DayApiSchema.nullable(),
  purchaseDate: DayApiSchema.nullable(),
  quantity: z.number(),
  unitPriceCents: z.number().int().nullable(),
});
// Spec 123 FR 8: the stored forecast; `minDate`/`emptyDate` only with status OK.
const ForecastApiSchema = z.object({
  computedOn: DayApiSchema.nullable(),
  dailyRate: z.number(),
  emptyDate: DayApiSchema.nullable(),
  minDate: DayApiSchema.nullable(),
  status: z.enum(['INSUFFICIENT_DATA', 'NO_CONSUMPTION', 'OK', 'SCHEDULED']),
  weeklyRate: z.number(),
});
const LeftoverApiSchema = z.object({
  date: DayApiSchema,
  lotId: z.uuid(),
  quantity: z.number(),
});

const BrandRefApiSchema = z.object({
  archived: z.boolean().optional(),
  description: z.string().nullish(),
  id: z.uuid(),
  isDefault: z.boolean().optional(),
  name: z.string(),
});
// The detail adds what the "Marcas" section needs (spec 133 FR 26).
export const BrandApiSchema = BrandRefApiSchema.extend({
  archived: z.boolean(),
  barcodes: z.array(z.string()),
  description: z.string().nullable(),
  estimatedUnitPriceCents: z.number().int().nullable(),
  isDefault: z.boolean(),
  notes: z.string().nullable(),
  quantity: z.number(),
});
const NextLotApiSchema = z.object({
  brandId: z.uuid(),
  expirationDate: DayApiSchema.nullable(),
  lotId: z.uuid(),
  openedAt: DayApiSchema.nullable(),
});

const ItemFields = {
  // Spec 133: the list carries only id/name/description/isDefault/archived; the detail overrides it with `BrandApiSchema`.
  brands: z.array(BrandRefApiSchema),
  category: CategoryRefSchema.nullable(),
  categoryId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  description: z.string(),
  // Spec 118: absent (not null) without a list or a typed price, which keeps the 1000-item list lean.
  effectiveShoppingListId: z.uuid().optional(),
  expirationStatus: LotStatusSchema,
  // Spec 123: absent (not null) to keep the 1000-item list lean; the list carries `forecast` only for an item with a
  // forecast row, the detail always.
  forecast: ForecastApiSchema.optional(),
  hasExpiredLot: z.boolean(),
  hasForecastRow: z.boolean().optional(),
  hasOpenLot: z.boolean(),
  id: z.uuid(),
  idealQuantity: z.number().nullable(),
  leftover: LeftoverApiSchema.optional(),
  location: LocationRefSchema.nullable(),
  locationId: z.uuid().nullable(),
  minQuantity: z.number().nullable(),
  nearestExpiration: DayApiSchema.nullable(),
  needsRestock: z.boolean(),
  nextLot: NextLotApiSchema.nullable(),
  notes: z.string().nullable(),
  openedShelfLifeDays: z.number().int().nullable(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  quantity: z.number(),
  quickStep: z.number().nullable(),
  restockQuantity: z.number(),
  shoppingListId: z.uuid().optional(),
  stockOnly: z.boolean(),
  unit: StockUnitApiSchema,
  updatedAt: z.iso.datetime(),
  warnDaysClosed: z.number().int(),
  warnDaysOpened: z.number().int(),
};

// The list never carries lots or movements (FR 34); the detail adds the lots with quantity > 0 (FR 35).
export const StockListItemApiSchema = z.object(ItemFields);
// Spec 123 FR 19: where the FORECAST row of the item sits ("Entrou na lista X como previsto · N").
const ForecastRowApiSchema = z.object({
  listId: z.uuid(),
  listName: z.string().nullable(),
  quantity: z.number(),
});
// Spec 123 FR 32: "Descartado nos últimos 90 dias".
const Waste90dApiSchema = z.object({
  count: z.number().int(),
  mainReason: z.enum(StockMovementReasons),
  quantity: z.number(),
  totals: z.array(z.object({ currency: z.string(), valueCents: z.number().int() })),
});
export const StockItemApiSchema = z.object({
  ...ItemFields,
  brands: z.array(BrandApiSchema),
  forecastRow: ForecastRowApiSchema.nullable(),
  lots: z.array(StockLotApiSchema),
  waste90d: Waste90dApiSchema.nullable(),
});
// Spec 186: the detail adds the routine tasks that take the item out of the stock (the list read never carries them).
export const StockItemDetailApiSchema = StockItemApiSchema.extend({
  routineTaskCount: z.number().int(),
  routineTasks: z.array(
    z.object({
      frequency: FrequencyApiSchema,
      quantity: z.string(),
      routineColor: z.string(),
      routineId: z.string(),
      routineName: z.string(),
      taskId: z.string(),
      taskName: z.string(),
      unit: StockUnitApiSchema,
    }),
  ),
});
export const ConsumptionWeeksApiSchema = z.object({
  weeks: z.array(z.object({ excluded: z.boolean(), quantity: z.number(), start: DayApiSchema })),
});

export const StockMovementApiSchema = z.object({
  brandId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  // Spec 123: the ENTRY price and the DISCARD value (recorded when it happened); absent when not set.
  currency: z.string().nullable(),
  id: z.uuid(),
  lotId: z.uuid(),
  note: z.string().nullable(),
  quantity: z.number(),
  reason: z.enum(StockMovementReasons).nullable(),
  type: z.enum(StockMovementTypes),
  unitPriceCents: z.number().int().nullable(),
  valueCents: z.number().int().nullable(),
  valueSource: z.enum(['ITEM_LAST', 'LOT', 'NONE']).nullable(),
  // `null` for a user who left the family, was deleted or never existed ("Ex-membro" in the UI).
  user: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  // Spec 186: the routine task behind a ROUTINE movement (`deleted` when the task or the mark is gone). Only on ROUTINE movements.
  routine: z
    .union([
      z.object({
        doneByName: z.string().nullable(),
        dueDate: DayApiSchema,
        routineId: z.string(),
        taskId: z.string(),
        taskName: z.string(),
      }),
      z.object({ deleted: z.literal(true) }),
    ])
    .optional(),
});
export const StockMovementResultApiSchema = z.object({
  item: StockItemApiSchema,
  movements: z.array(StockMovementApiSchema),
});
export const StockMovementPageApiSchema = z.object({
  items: z.array(StockMovementApiSchema),
  nextCursor: z.string().nullable(),
});
export const StockSuggestionApiSchema = z.object({
  items: z.array(
    z.object({
      brand: z.string().nullable(),
      description: z.string(),
      id: z.uuid(),
      quantity: z.number(),
      score: z.number(),
      unit: StockUnitApiSchema,
    }),
  ),
});
const OwnerChangeSideSchema = z.object({ from: z.string().nullable(), to: z.string().nullable() });
export const OwnerChangePreviewApiSchema = z.object({
  category: OwnerChangeSideSchema,
  location: OwnerChangeSideSchema,
  shoppingList: OwnerChangeSideSchema,
  // Spec 186: the routine tasks that stop taking the item out when its owner changes (their routine has another owner).
  routineLinksRemoved: z.array(z.object({ taskId: z.string(), taskName: z.string() })),
});

function toList(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined || Array.isArray(value)) {
    return value;
  }

  return [value];
}

const ListQueryIds = z
  .union([z.uuid(), z.array(z.uuid())])
  .optional()
  .transform(toList);

export const ListStockItemsQuerySchema = z.object({
  categoryId: ListQueryIds,
  locationId: ListQueryIds,
  owner: OwnerTypeApiSchema.optional(),
  ownerId: z.uuid().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  today: DayApiSchema.optional(),
});
// Spec 123 FR 30: `month` is YYYY-MM; `topLimit=all` lists every item of the month.
export const WasteQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  owner: OwnerTypeApiSchema.optional(),
  ownerId: z.uuid().optional(),
  topLimit: z.literal('all').optional(),
});
const WasteTotalsSchema = z.array(z.object({ currency: z.string(), valueCents: z.number().int() }));
export const WasteApiSchema = z.object({
  byCategory: z.array(
    z.object({
      category: z.object({ id: z.uuid(), name: z.string() }).nullable(),
      count: z.number().int(),
      totals: WasteTotalsSchema,
    }),
  ),
  byReason: z.array(
    z.object({
      count: z.number().int(),
      reason: z.enum(StockMovementReasons),
      totals: WasteTotalsSchema,
    }),
  ),
  firstMonth: z.string().nullable(),
  month: z.string(),
  moreItemsCount: z.number().int(),
  previousMonth: z.array(
    z.object({
      currency: z.string(),
      discardCount: z.number().int(),
      valueCents: z.number().int(),
    }),
  ),
  summary: z.object({
    discardCount: z.number().int(),
    itemCount: z.number().int(),
    unpricedCount: z.number().int(),
  }),
  topItems: z.array(
    z.object({
      count: z.number().int(),
      description: z.string(),
      itemId: z.uuid(),
      mainReason: z.enum(StockMovementReasons),
      quantity: z.number(),
      totals: WasteTotalsSchema,
      unit: StockUnitApiSchema,
    }),
  ),
  totals: z.array(
    z.object({
      currency: z.string(),
      discardCount: z.number().int(),
      itemCount: z.number().int(),
      unpricedCount: z.number().int(),
      valueCents: z.number().int(),
    }),
  ),
});
export const DayQuerySchema = z.object({ today: DayApiSchema.optional() });
export const MovementsQuerySchema = z.object({ cursor: z.string().min(1).max(200).optional() });
// Spec 117 FR 29: without owner the search covers every owner the requester can write.
export const SuggestionsQuerySchema = z.object({
  owner: OwnerTypeApiSchema.optional(),
  ownerId: z.uuid().optional(),
  q: z.string().trim().min(2).max(100),
});
export const FrequentQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(10).optional(),
  today: DayApiSchema.optional(),
});
export const UndoGestureApiSchema = z.object({ gestureId: z.uuid() }).strict();
export const GestureExpirationApiSchema = z
  .object({ expirationDate: DayApiSchema, today: DayApiSchema.optional() })
  .strict();
export const OwnerChangePreviewQuerySchema = z.object({
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
});

// Spec 125 section 7: no owner = every owner the user can read; owner and ownerId come together.
export const CatalogOwnerQuerySchema = z
  .object({
    includeArchived: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true'),
    owner: OwnerTypeApiSchema.optional(),
    ownerId: z.uuid().optional(),
  })
  .refine((value) => (value.owner === undefined) === (value.ownerId === undefined), {
    message: 'owner and ownerId go together',
  });
export const CatalogSuggestionsBodySchema = z
  .object({
    keys: z.array(z.string().min(1)).max(50).optional(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
  })
  .strict();
// Spec 125 FR 21-23: an item decision for the delete of something in use.
export const DeleteCatalogQuerySchema = z.object({
  moveTo: z.union([z.uuid(), z.literal('none')]).optional(),
});
const ColorApiSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be #RRGGBB');
const IconApiSchema = z.string().min(1).max(64);
const AppearanceUpdateFields = {
  applyToChildren: z.boolean(),
  childColors: z.record(z.uuid(), ColorApiSchema),
  color: ColorApiSchema,
  icon: IconApiSchema,
};
export const CreateStockCategoryApiSchema = z
  .object({
    color: ColorApiSchema,
    financeCategoryId: z.uuid().nullish(),
    icon: IconApiSchema,
    name: CatalogNameSchema,
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    parentId: z.uuid().nullish(),
  })
  .strict();
export const UpdateStockCategoryApiSchema = z
  .object({
    ...AppearanceUpdateFields,
    financeCategoryId: z.uuid().nullable(),
    name: CatalogNameSchema,
    parentId: z.uuid().nullable(),
    status: z.enum(StockCatalogStatus),
  })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one field is required',
  });
export const CreateStockLocationApiSchema = z
  .object({
    color: ColorApiSchema,
    icon: IconApiSchema,
    name: CatalogNameSchema,
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    parentId: z.uuid().nullish(),
  })
  .strict();
export const UpdateStockLocationApiSchema = z
  .object({
    ...AppearanceUpdateFields,
    name: CatalogNameSchema,
    parentId: z.uuid().nullable(),
    status: z.enum(StockCatalogStatus),
  })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one field is required',
  });

export interface StockCategoryNodeOutput {
  children: StockCategoryNodeOutput[];
  color: string;
  effectiveFinanceCategoryId: null | string;
  financeCategoryId: null | string;
  icon: string;
  id: string;
  itemCount: number;
  name: string;
  owner: 'FAMILY' | 'USER';
  ownerId: string;
  parentId: null | string;
  status: 'ACTIVE' | 'ARCHIVED';
}
export interface StockLocationNodeOutput {
  children: StockLocationNodeOutput[];
  color: string;
  icon: string;
  id: string;
  itemCount: number;
  name: string;
  owner: 'FAMILY' | 'USER';
  ownerId: string;
  parentId: null | string;
  status: 'ACTIVE' | 'ARCHIVED';
}
export const StockCategoryNodeApiSchema: z.ZodType<StockCategoryNodeOutput> = z.lazy(() =>
  z.object({
    children: z.array(StockCategoryNodeApiSchema),
    color: z.string(),
    effectiveFinanceCategoryId: z.uuid().nullable(),
    financeCategoryId: z.uuid().nullable(),
    icon: z.string(),
    id: z.uuid(),
    itemCount: z.number().int(),
    name: z.string(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    parentId: z.uuid().nullable(),
    status: z.enum(StockCatalogStatus),
  }),
);
export const StockLocationNodeApiSchema: z.ZodType<StockLocationNodeOutput> = z.lazy(() =>
  z.object({
    children: z.array(StockLocationNodeApiSchema),
    color: z.string(),
    icon: z.string(),
    id: z.uuid(),
    itemCount: z.number().int(),
    name: z.string(),
    owner: OwnerTypeApiSchema,
    ownerId: z.uuid(),
    parentId: z.uuid().nullable(),
    status: z.enum(StockCatalogStatus),
  }),
);
export const StockLocationTreeApiSchema = z.object({ items: z.array(StockLocationNodeApiSchema) });
export const StockCategoryTreeApiSchema = z.object({ items: z.array(StockCategoryNodeApiSchema) });
export const StockCategoryApiSchema = z.object({
  color: z.string(),
  financeCategoryId: z.uuid().nullable(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  parentId: z.uuid().nullable(),
  status: z.enum(StockCatalogStatus),
});
export const StockCategoryListApiSchema = z.object({ items: z.array(StockCategoryApiSchema) });
export const StockLocationApiSchema = z.object({
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  itemCount: z.number().int().optional(),
  name: z.string(),
  owner: OwnerTypeApiSchema,
  ownerId: z.uuid(),
  parentId: z.uuid().nullable(),
  // Only on `GET /stock/locations/:id` ("Kitchen / Fridge").
  path: z.string().optional(),
  status: z.enum(StockCatalogStatus),
});
export const StockItemResultApiSchema = z.object({ item: StockItemApiSchema });
export const StockFrequentApiSchema = z.object({ items: z.array(StockListItemApiSchema) });
export const StockLocationListApiSchema = z.object({ items: z.array(StockLocationApiSchema) });

export type CreateStockCategoryApiInput = z.infer<typeof CreateStockCategoryApiSchema>;
export type CreateStockItemApiInput = z.infer<typeof CreateStockItemApiSchema>;
export type CreateStockLocationApiInput = z.infer<typeof CreateStockLocationApiSchema>;
export type CreateStockMovementApiInput = z.infer<typeof CreateStockMovementApiSchema>;
export type StockItemApiOutput = z.infer<typeof StockItemApiSchema>;
export type StockItemDetailApiOutput = z.infer<typeof StockItemDetailApiSchema>;
export type StockListItemApiOutput = z.infer<typeof StockListItemApiSchema>;
export type UpdateStockCategoryApiInput = z.infer<typeof UpdateStockCategoryApiSchema>;
export type UpdateStockItemApiInput = z.infer<typeof UpdateStockItemApiSchema>;
export type UpdateStockLocationApiInput = z.infer<typeof UpdateStockLocationApiSchema>;
export type WasteApiOutput = z.infer<typeof WasteApiSchema>;

export class CreateStockCategoryBody extends createZodDto(CreateStockCategoryApiSchema) {}
export class CreateStockItemBody extends createZodDto(CreateStockItemApiSchema) {}
export class CreateStockLocationBody extends createZodDto(CreateStockLocationApiSchema) {}
// A union cannot be a DTO base: Swagger documents the discriminator, the schema above validates the body.
export class ConsumptionWeeksOutput extends createZodDto(ConsumptionWeeksApiSchema) {}
export class CreateStockMovementBody extends createZodDto(
  z.looseObject({ type: z.enum(StockMovementTypes) }),
) {}
export class GestureExpirationBody extends createZodDto(
  z.looseObject({ expirationDate: z.string() }),
) {}
export class OwnerChangePreviewOutput extends createZodDto(OwnerChangePreviewApiSchema) {}
export class StockCategoryListOutput extends createZodDto(StockCategoryListApiSchema) {}
export class StockCategoryOutput extends createZodDto(StockCategoryApiSchema) {}
export class StockCategoryTreeOutput extends createZodDto(StockCategoryTreeApiSchema) {}
export class StockFrequentOutput extends createZodDto(StockFrequentApiSchema) {}
export class StockItemDetailOutput extends createZodDto(StockItemDetailApiSchema) {}
export class StockItemOutput extends createZodDto(StockItemApiSchema) {}
export class StockItemResultOutput extends createZodDto(StockItemResultApiSchema) {}
export class StockListItemOutput extends createZodDto(StockListItemApiSchema) {}
export class StockLocationListOutput extends createZodDto(StockLocationListApiSchema) {}
export class StockLocationOutput extends createZodDto(StockLocationApiSchema) {}
export class StockLocationTreeOutput extends createZodDto(StockLocationTreeApiSchema) {}
export class StockMovementPageOutput extends createZodDto(StockMovementPageApiSchema) {}
export class StockMovementResultOutput extends createZodDto(StockMovementResultApiSchema) {}
export class StockSuggestionOutput extends createZodDto(StockSuggestionApiSchema) {}
export class UndoGestureBody extends createZodDto(z.looseObject({ gestureId: z.string() })) {}
export class UpdateStockCategoryBody extends createZodDto(UpdateStockCategoryApiSchema) {}
export class UpdateStockItemBody extends createZodDto(UpdateStockItemApiSchema) {}
export class UpdateStockLocationBody extends createZodDto(UpdateStockLocationApiSchema) {}
export class WasteOutput extends createZodDto(WasteApiSchema) {}
