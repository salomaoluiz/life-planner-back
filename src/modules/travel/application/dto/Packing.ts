import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { PackingQuantityMode } from '@travel/domain/enum';
import { PACKING_PRESET_KEYS } from '@travel/domain/service/PackingPresets';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const LocaleSchema = z.enum(['en-US', 'pt-BR']).default('en-US');
const NameSchema = z.string().trim().min(1).max(120);
const CategorySchema = z.string().trim().min(1).max(40);
// An empty note is no note.
const NotesSchema = z
  .string()
  .trim()
  .max(200)
  .transform((value) => (value === '' ? null : value));
const QuantitySchema = z.number().int().min(1).max(999);

export const GetTripPackingSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  summary: z.boolean().optional(),
  tripId: IdSchema,
});
export type GetTripPackingInput = z.input<typeof GetTripPackingSchema>;

// FR 2: `perTraveler` creates one item per traveler and excludes a whose; the quantity must fit the mode (the use
// case checks it).
export const CreatePackingItemsSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    category: CategorySchema,
    name: NameSchema,
    notes: NotesSchema.nullable().optional(),
    perTraveler: z.boolean().optional(),
    quantity: QuantitySchema.nullable().optional(),
    quantityMax: QuantitySchema.nullable().optional(),
    quantityMode: z.enum(PackingQuantityMode).default(PackingQuantityMode.NONE),
    toBuy: z.boolean().optional(),
    travelerId: IdSchema.nullable().optional(),
    tripId: IdSchema,
    userId: IdSchema,
  })
  .refine((input) => !(input.perTraveler && input.travelerId), {
    message: 'Send travelerId or perTraveler, not both',
    path: ['perTraveler'],
  });
export type CreatePackingItemsInput = z.input<typeof CreatePackingItemsSchema>;

export const UpdatePackingItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  category: CategorySchema.optional(),
  id: IdSchema,
  name: NameSchema.optional(),
  notes: NotesSchema.nullable().optional(),
  quantity: QuantitySchema.nullable().optional(),
  quantityMax: QuantitySchema.nullable().optional(),
  quantityMode: z.enum(PackingQuantityMode).optional(),
  toBuy: z.boolean().optional(),
  travelerId: IdSchema.nullable().optional(),
});
export type UpdatePackingItemInput = z.input<typeof UpdatePackingItemSchema>;

export const PackingItemRefSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  userId: IdSchema,
});
export type PackingItemRefInput = z.input<typeof PackingItemRefSchema>;

export const UnpackSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    scope: z.enum(['ALL', 'SHARED', 'TRAVELER']),
    travelerId: IdSchema.optional(),
    tripId: IdSchema,
  })
  .refine((input) => (input.scope === 'TRAVELER') === (input.travelerId !== undefined), {
    message: 'travelerId goes with the TRAVELER scope only',
    path: ['travelerId'],
  });
export type UnpackInput = z.input<typeof UnpackSchema>;

export const RenamePackingCategorySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  from: CategorySchema,
  to: CategorySchema,
  tripId: IdSchema,
});
export type RenamePackingCategoryInput = z.input<typeof RenamePackingCategorySchema>;

const TemplateItemSchema = z.object({
  category: CategorySchema,
  name: NameSchema,
  notes: NotesSchema.nullable()
    .optional()
    .transform((value) => value ?? null),
  perTraveler: z.boolean().default(false),
  quantity: QuantitySchema.nullable()
    .optional()
    .transform((value) => value ?? null),
  quantityMax: QuantitySchema.nullable()
    .optional()
    .transform((value) => value ?? null),
  quantityMode: z.enum(PackingQuantityMode).default(PackingQuantityMode.NONE),
});

export const ApplyPackingTemplatesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  locale: LocaleSchema,
  templates: z
    .array(
      z.union([
        z.object({ preset: z.enum(PACKING_PRESET_KEYS as [string, ...string[]]) }),
        z.object({ templateId: IdSchema }),
      ]),
    )
    .min(1)
    .max(5),
  travelerId: IdSchema.nullable().optional(),
  tripId: IdSchema,
  userId: IdSchema,
});
export type ApplyPackingTemplatesInput = z.input<typeof ApplyPackingTemplatesSchema>;

export const ListPackingTemplatesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  locale: LocaleSchema,
});
export type ListPackingTemplatesInput = z.input<typeof ListPackingTemplatesSchema>;

export const PackingTemplateRefSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type PackingTemplateRefInput = z.input<typeof PackingTemplateRefSchema>;

const TemplateNameSchema = z.string().trim().min(1).max(60);

export const CreatePackingTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  items: z.array(TemplateItemSchema).max(200),
  name: TemplateNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  userId: IdSchema,
});
export type CreatePackingTemplateInput = z.input<typeof CreatePackingTemplateSchema>;

export const UpdatePackingTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  items: z.array(TemplateItemSchema).max(200).optional(),
  name: TemplateNameSchema.optional(),
});
export type UpdatePackingTemplateInput = z.input<typeof UpdatePackingTemplateSchema>;

export const SavePackingAsTemplateSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  name: TemplateNameSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  tripId: IdSchema,
  userId: IdSchema,
});
export type SavePackingAsTemplateInput = z.input<typeof SavePackingAsTemplateSchema>;

export const DeletePackingTemplatesByOwnerSchema = z.object({
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
export type DeletePackingTemplatesByOwnerInput = z.input<
  typeof DeletePackingTemplatesByOwnerSchema
>;
