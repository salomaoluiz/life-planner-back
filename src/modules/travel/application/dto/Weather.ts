import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const LanguageSchema = z.enum(['en', 'pt']).default('en');

export const GetTripWeatherSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  destinationId: IdSchema.optional(),
  id: IdSchema,
  language: LanguageSchema,
  now: z.date().optional(),
});
export type GetTripWeatherInput = z.input<typeof GetTripWeatherSchema>;

// Spec 158 section 7: `q` trimmed 2–80, default the destination name.
export const SearchDestinationCitiesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  destinationId: IdSchema,
  id: IdSchema,
  language: LanguageSchema,
  now: z.date().optional(),
  q: z.string().trim().min(2).max(80).optional(),
});
export type SearchDestinationCitiesInput = z.input<typeof SearchDestinationCitiesSchema>;

export const SetDestinationCitySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  destinationId: IdSchema,
  id: IdSchema,
  language: LanguageSchema,
  now: z.date().optional(),
  // The search the user made in the modal (additive): the chosen city must be one of its candidates.
  q: z.string().trim().min(2).max(80).optional(),
  sourceId: z.number().int().positive(),
});
export type SetDestinationCityInput = z.input<typeof SetDestinationCitySchema>;

export const ResolveDestinationGeoSchema = z.object({
  destinationIds: z.array(IdSchema),
  language: LanguageSchema,
  now: z.date().optional(),
});
export type ResolveDestinationGeoInput = z.input<typeof ResolveDestinationGeoSchema>;
