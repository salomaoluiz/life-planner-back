import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripPlacePriority } from '@travel/domain/enum';

// Spec 149 section 7. Absent optional fields are omitted (spec 079 style). Write bodies are validated by the use cases.
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const PlacesQuerySchema = z.object({
  summary: BooleanQuery.optional(),
});
export const VisitedQuerySchema = z.object({
  categoryKey: z.string().max(80).optional(),
  cursor: z.string().max(500).optional(),
  minRating: z.coerce.number().int().min(1).max(5).optional(),
  q: z.string().max(80).optional(),
  recommended: BooleanQuery.optional(),
});
export const CategoriesQuerySchema = z.object({
  ownerId: z.uuid(),
  ownerType: z.enum(['USER', 'FAMILY']),
});

const CategoryLookupSchema = z.strictObject({
  archived: z.boolean(),
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
});
const LookupsSchema = z.strictObject({ categories: z.array(CategoryLookupSchema) });
const VisitSchema = z.strictObject({
  rating: z.number().int().optional(),
  recommend: z.boolean().optional(),
  visitedOn: z.iso.date(),
});
const PlaceApiSchema = z.strictObject({
  address: z.string().optional(),
  categoryId: z.uuid().optional(),
  cost: z.strictObject({ amount: z.number().int(), currency: z.string() }).optional(),
  destinationId: z.uuid().optional(),
  id: z.uuid(),
  mapsUrl: z.string().optional(),
  name: z.string(),
  notes: z.string().optional(),
  openingHours: z.string().optional(),
  priority: z.enum(TripPlacePriority),
  // Spec 150 FR 15: dates inside the trip where the place has an itinerary item (the full list only).
  scheduledOn: z.array(z.iso.date()).optional(),
  visit: VisitSchema.optional(),
});
const PlacesApiSchema = z.strictObject({
  canWrite: z.boolean(),
  counts: z.strictObject({
    must: z.number().int(),
    total: z.number().int(),
    visited: z.number().int(),
  }),
  estimate: z
    .strictObject({
      brl: z.number().int(),
      missing: z.array(z.strictObject({ amount: z.number().int(), currency: z.string() })),
      stillToVisit: z.boolean(),
    })
    .optional(),
  items: z.array(PlaceApiSchema),
  lookups: LookupsSchema,
});
const PlaceWriteApiSchema = z.strictObject({ item: PlaceApiSchema, lookups: LookupsSchema });
const PlaceItemApiSchema = z.strictObject({ item: PlaceApiSchema });
const VisitedApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      categoryId: z.uuid().optional(),
      countryCode: z.string(),
      destinationName: z.string(),
      id: z.uuid(),
      mapsUrl: z.string().optional(),
      name: z.string(),
      notes: z.string().optional(),
      tripId: z.uuid(),
      tripName: z.string(),
      visit: VisitSchema,
    }),
  ),
  lookups: LookupsSchema,
  nextCursor: z.string().nullable(),
});
const PlaceCategoryApiSchema = z.strictObject({
  archived: z.boolean(),
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  placeCount: z.number().int(),
  suggestionKey: z.string().optional(),
});
const CategoriesApiSchema = z.strictObject({
  items: z.array(PlaceCategoryApiSchema),
  readOnly: z.boolean(),
  suggestions: z.array(
    z.strictObject({ color: z.string(), icon: z.string(), key: z.string(), name: z.string() }),
  ),
});
const CategoryItemApiSchema = z.strictObject({ item: PlaceCategoryApiSchema });

export type CategoriesApiType = z.infer<typeof CategoriesApiSchema>;
export type CategoryItemApiType = z.infer<typeof CategoryItemApiSchema>;
export type PlaceApiType = z.infer<typeof PlaceApiSchema>;
export type PlaceItemApiType = z.infer<typeof PlaceItemApiSchema>;
export type PlacesApiType = z.infer<typeof PlacesApiSchema>;
export type PlaceWriteApiType = z.infer<typeof PlaceWriteApiSchema>;
export type VisitedApiType = z.infer<typeof VisitedApiSchema>;

export class CategoriesOutput extends createZodDto(CategoriesApiSchema) {}
export class CategoryItemOutput extends createZodDto(CategoryItemApiSchema) {}
export class PlaceItemOutput extends createZodDto(PlaceItemApiSchema) {}
export class PlacesOutput extends createZodDto(PlacesApiSchema) {}
export class PlaceWriteOutput extends createZodDto(PlaceWriteApiSchema) {}
export class VisitedOutput extends createZodDto(VisitedApiSchema) {}
