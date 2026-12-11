import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { PackingQuantityMode, TripTravelerKind } from '@travel/domain/enum';

// Spec 156 section 7. Absent optional fields are omitted (spec 079 style). Write bodies are validated by the use cases.
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const PackingQuerySchema = z.object({
  summary: BooleanQuery.optional(),
});
export const PackingTemplatesQuerySchema = z.object({
  locale: z.enum(['en-US', 'pt-BR']).optional(),
});

const TravelerLookupSchema = z.strictObject({
  id: z.uuid(),
  isMe: z.boolean(),
  kind: z.enum(TripTravelerKind),
  name: z.string(),
});
const UserLookupSchema = z.strictObject({ id: z.uuid(), name: z.string() });
const LookupsSchema = z.strictObject({
  travelers: z.array(TravelerLookupSchema),
  users: z.array(UserLookupSchema),
});
const ItemSchema = z.strictObject({
  category: z.string(),
  categoryKey: z.string(),
  effectiveQuantity: z.number().int().optional(),
  id: z.uuid(),
  name: z.string(),
  notes: z.string().optional(),
  packedAt: z.iso.datetime().optional(),
  packedBy: z.uuid().optional(),
  quantity: z.number().int().optional(),
  quantityMax: z.number().int().optional(),
  quantityMode: z.enum(PackingQuantityMode),
  toBuy: z.boolean().optional(),
  travelerId: z.uuid().optional(),
});
const CategorySchema = z.strictObject({
  key: z.string(),
  name: z.string(),
  packed: z.number().int(),
  preset: z.string().optional(),
  total: z.number().int(),
});
const CountsSchema = z.strictObject({
  packed: z.number().int(),
  toBuy: z.number().int(),
  total: z.number().int(),
});
const PackingApiSchema = z.strictObject({
  canWrite: z.boolean(),
  categories: z.array(CategorySchema),
  counts: CountsSchema,
  items: z.array(ItemSchema).optional(),
  lookups: LookupsSchema.optional(),
  tripDays: z.number().int(),
});
const ItemsWriteApiSchema = z.strictObject({ items: z.array(ItemSchema), lookups: LookupsSchema });
const ItemWriteApiSchema = z.strictObject({ item: ItemSchema, lookups: LookupsSchema });
const ItemOnlyApiSchema = z.strictObject({ item: ItemSchema });
const ApplyApiSchema = z.strictObject({
  created: z.number().int(),
  items: z.array(ItemSchema),
  lookups: LookupsSchema,
  skipped: z.number().int(),
});
const UnpackApiSchema = z.strictObject({ unpacked: z.number().int() });
// `itemIds` lets the history entry read what the rename touched.
const RenameApiSchema = z.strictObject({ itemIds: z.array(z.uuid()), updated: z.number().int() });

const TemplateItemApiSchema = z.strictObject({
  category: z.string(),
  name: z.string(),
  notes: z.string().optional(),
  perTraveler: z.boolean(),
  quantity: z.number().int().optional(),
  quantityMax: z.number().int().optional(),
  quantityMode: z.enum(PackingQuantityMode),
});
const PresetApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      category: z.string(),
      name: z.string(),
      quantity: z.number().int().optional(),
      quantityMax: z.number().int().optional(),
      quantityMode: z.enum(PackingQuantityMode),
    }),
  ),
  key: z.enum(['BASIC']),
  name: z.string(),
});
const TemplateApiSchema = z.strictObject({
  id: z.uuid(),
  items: z.array(TemplateItemApiSchema),
  name: z.string(),
  ownerId: z.uuid(),
  ownerType: z.enum(OwnerType),
});
const TemplatesApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      canWrite: z.boolean(),
      categoryCount: z.number().int(),
      id: z.uuid(),
      itemCount: z.number().int(),
      name: z.string(),
      ownerId: z.uuid(),
      ownerType: z.enum(OwnerType),
    }),
  ),
  presets: z.array(PresetApiSchema),
});
const TemplateWriteApiSchema = z.strictObject({ template: TemplateApiSchema });
const TemplateReadApiSchema = z.strictObject({
  canWrite: z.boolean(),
  template: TemplateApiSchema,
});

export type PackingApiType = z.infer<typeof PackingApiSchema>;
export type PackingApplyApiType = z.infer<typeof ApplyApiSchema>;
export type PackingItemApiType = z.infer<typeof ItemSchema>;
export type PackingItemOnlyApiType = z.infer<typeof ItemOnlyApiSchema>;
export type PackingItemsWriteApiType = z.infer<typeof ItemsWriteApiSchema>;
export type PackingItemWriteApiType = z.infer<typeof ItemWriteApiSchema>;
export type PackingLookupsApiType = z.infer<typeof LookupsSchema>;
export type PackingRenameApiType = z.infer<typeof RenameApiSchema>;
export type PackingTemplateApiType = z.infer<typeof TemplateApiSchema>;
export type PackingTemplateReadApiType = z.infer<typeof TemplateReadApiSchema>;
export type PackingTemplatesApiType = z.infer<typeof TemplatesApiSchema>;
export type PackingTemplateWriteApiType = z.infer<typeof TemplateWriteApiSchema>;
export type PackingUnpackApiType = z.infer<typeof UnpackApiSchema>;

export class PackingApplyOutput extends createZodDto(ApplyApiSchema) {}
export class PackingItemOnlyOutput extends createZodDto(ItemOnlyApiSchema) {}
export class PackingItemsWriteOutput extends createZodDto(ItemsWriteApiSchema) {}
export class PackingItemWriteOutput extends createZodDto(ItemWriteApiSchema) {}
export class PackingOutput extends createZodDto(PackingApiSchema) {}
export class PackingRenameOutput extends createZodDto(RenameApiSchema) {}
export class PackingTemplateReadOutput extends createZodDto(TemplateReadApiSchema) {}
export class PackingTemplatesOutput extends createZodDto(TemplatesApiSchema) {}
export class PackingTemplateWriteOutput extends createZodDto(TemplateWriteApiSchema) {}
export class PackingUnpackOutput extends createZodDto(UnpackApiSchema) {}
