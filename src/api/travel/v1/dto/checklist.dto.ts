import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ChecklistState, TripChecklistGroup, TripTravelerKind } from '@travel/domain/enum';

// Spec 155 section 7. Absent optional fields are omitted (spec 079 style). Write bodies are validated by the use cases.
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const ChecklistQuerySchema = z.object({
  summary: BooleanQuery.optional(),
  today: z.iso.date(),
});
export const TemplatesQuerySchema = z.object({
  locale: z.enum(['en-US', 'pt-BR']).optional(),
});

const TravelerLookupSchema = z.strictObject({
  id: z.uuid(),
  kind: z.enum(TripTravelerKind),
  name: z.string(),
});
const UserLookupSchema = z.strictObject({ id: z.uuid(), name: z.string() });
const LookupsSchema = z.strictObject({
  travelers: z.array(TravelerLookupSchema),
  users: z.array(UserLookupSchema),
});
const ItemSchema = z.strictObject({
  daysBefore: z.number().int().optional(),
  doneAt: z.iso.datetime().optional(),
  doneBy: z.uuid().optional(),
  dueDate: z.iso.date().optional(),
  group: z.enum(TripChecklistGroup),
  id: z.uuid(),
  notes: z.string().optional(),
  state: z.enum(ChecklistState),
  title: z.string(),
  travelerId: z.uuid().optional(),
});
const ChecklistApiSchema = z.strictObject({
  canWrite: z.boolean(),
  counts: z.strictObject({
    done: z.number().int(),
    dueSoon: z.number().int(),
    late: z.number().int(),
    noDeadline: z.number().int(),
    total: z.number().int(),
  }),
  items: z.array(ItemSchema),
  lookups: LookupsSchema.optional(),
  nextDue: z.iso.date().optional(),
  suggestedPreset: z.enum(['DOMESTIC', 'INTERNATIONAL']),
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

const TemplateItemApiSchema = z.strictObject({
  daysBefore: z.number().int().optional(),
  group: z.enum(TripChecklistGroup),
  notes: z.string().optional(),
  perTraveler: z.boolean(),
  title: z.string(),
});
const PresetApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      daysBefore: z.number().int().optional(),
      group: z.enum(TripChecklistGroup),
      perTraveler: z.boolean(),
      title: z.string(),
    }),
  ),
  key: z.enum(['DOMESTIC', 'HOME', 'INTERNATIONAL']),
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

export type ApplyApiType = z.infer<typeof ApplyApiSchema>;
export type ChecklistApiType = z.infer<typeof ChecklistApiSchema>;
export type ChecklistItemApiType = z.infer<typeof ItemSchema>;
export type ChecklistLookupsApiType = z.infer<typeof LookupsSchema>;
export type ItemOnlyApiType = z.infer<typeof ItemOnlyApiSchema>;
export type ItemsWriteApiType = z.infer<typeof ItemsWriteApiSchema>;
export type ItemWriteApiType = z.infer<typeof ItemWriteApiSchema>;
export type TemplateApiType = z.infer<typeof TemplateApiSchema>;
export type TemplateReadApiType = z.infer<typeof TemplateReadApiSchema>;
export type TemplatesApiType = z.infer<typeof TemplatesApiSchema>;
export type TemplateWriteApiType = z.infer<typeof TemplateWriteApiSchema>;

export class ApplyOutput extends createZodDto(ApplyApiSchema) {}
export class ChecklistItemWriteOutput extends createZodDto(ItemWriteApiSchema) {}
export class ChecklistOutput extends createZodDto(ChecklistApiSchema) {}
export class ChecklistTemplateReadOutput extends createZodDto(TemplateReadApiSchema) {}
export class ChecklistTemplatesOutput extends createZodDto(TemplatesApiSchema) {}
export class ChecklistTemplateWriteOutput extends createZodDto(TemplateWriteApiSchema) {}
export class ItemOnlyOutput extends createZodDto(ItemOnlyApiSchema) {}
export class ItemsWriteOutput extends createZodDto(ItemsWriteApiSchema) {}
