import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripPlacePriority } from '@travel/domain/enum';
import { PLACE_CATEGORY_PRESETS } from '@travel/domain/service/PlaceCategoryPresets';
import { PlaceEstimateRate } from '@travel/domain/service/PlaceEstimate';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const LanguageSchema = z.enum(['en-US', 'pt-BR']).default('en-US');
const ColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const PresetKeySchema = z.enum(
  PLACE_CATEGORY_PRESETS.map((preset) => preset.key) as [string, ...string[]],
);
const CostSchema = z.object({
  amount: z.number().int().min(0).max(99_999_999_999),
  currency: z.string().length(3),
});

// Spec 149 FR 1: every field may be sent on create; on update any subset (`null` clears an optional one).
const PlaceShape = {
  address: z.string().trim().max(200).nullable().optional(),
  categoryId: IdSchema.nullable().optional(),
  categorySuggestionKey: PresetKeySchema.optional(),
  cost: CostSchema.nullable().optional(),
  destinationId: IdSchema.nullable().optional(),
  language: LanguageSchema,
  mapsUrl: z.string().trim().max(2048).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  openingHours: z.string().trim().max(120).nullable().optional(),
  priority: z.enum(TripPlacePriority).optional(),
};
const NotBothCategories = {
  message: 'Send categoryId or categorySuggestionKey, not both',
  path: ['categorySuggestionKey'],
};

export const CreateTripPlaceSchema = z
  .object({
    ...PlaceShape,
    accessibleOwners: AccessibleOwnersSchema,
    name: z.string().trim().min(1).max(80),
    tripId: IdSchema,
    userId: IdSchema,
  })
  .refine((input) => !(input.categoryId && input.categorySuggestionKey), NotBothCategories);
export type CreateTripPlaceInput = z.input<typeof CreateTripPlaceSchema>;

export const UpdateTripPlaceSchema = z
  .object({
    ...PlaceShape,
    accessibleOwners: AccessibleOwnersSchema,
    id: IdSchema,
    name: z.string().trim().min(1).max(80).optional(),
  })
  .refine((input) => !(input.categoryId && input.categorySuggestionKey), NotBothCategories);
export type UpdateTripPlaceInput = z.input<typeof UpdateTripPlaceSchema>;

export const PlaceIdSchema = z.object({ accessibleOwners: AccessibleOwnersSchema, id: IdSchema });
export type PlaceIdInput = z.input<typeof PlaceIdSchema>;

export const SetPlaceVisitedSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  rating: z.number().int().min(1).max(5).nullable().optional(),
  recommend: z.boolean().nullable().optional(),
  visitedOn: z.iso.date(),
});
export type SetPlaceVisitedInput = z.input<typeof SetPlaceVisitedSchema>;

// The API passes the way to read rates (finance/investment) and the minor unit factor; the use case owns the rule.
export const ListTripPlacesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  minorFactor: z
    .custom<(currency: string) => number>((value) => typeof value === 'function')
    .optional(),
  resolveRates: z
    .custom<
      (currencies: string[]) => Promise<PlaceEstimateRate[]>
    >((value) => typeof value === 'function')
    .optional(),
  summary: z.boolean().default(false),
});
export type ListTripPlacesInput = z.input<typeof ListTripPlacesSchema>;

export const ListVisitedPlacesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  categoryKey: z.string().max(80).optional(),
  cursor: z.string().max(500).optional(),
  minRating: z.number().int().min(1).max(5).optional(),
  q: z.string().trim().max(80).optional(),
  recommended: z.boolean().optional(),
});
export type ListVisitedPlacesInput = z.input<typeof ListVisitedPlacesSchema>;

export const ListPlaceCategoriesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  language: LanguageSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
});
export type ListPlaceCategoriesInput = z.input<typeof ListPlaceCategoriesSchema>;

export const CreatePlaceCategorySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  color: ColorSchema,
  icon: z.string().min(1).max(64),
  iconCatalog: z.array(z.string()).optional(),
  name: z.string().trim().min(1).max(40),
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
});
export type CreatePlaceCategoryInput = z.input<typeof CreatePlaceCategorySchema>;

export const UpdatePlaceCategorySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  archived: z.boolean().optional(),
  color: ColorSchema.optional(),
  icon: z.string().min(1).max(64).optional(),
  iconCatalog: z.array(z.string()).optional(),
  id: IdSchema,
  name: z.string().trim().min(1).max(40).optional(),
});
export type UpdatePlaceCategoryInput = z.input<typeof UpdatePlaceCategorySchema>;
