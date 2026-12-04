import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripGroup, TripStatus, TripTravelerKind } from '@travel/domain/enum';

const DaySchema = z.iso.date();
const BooleanQuery = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

// Spec 143 section 7. Write bodies are validated by the use cases; these schemas shape the query strings and the
// responses. `today` is the caller's local day; a client that omits it gets the server's UTC day.
export const TodayQuerySchema = z.object({ today: DaySchema.optional() });
export const ListQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  group: z.enum(TripGroup),
  includeCancelled: BooleanQuery,
  ownerId: z.uuid().optional(),
  today: DaySchema.optional(),
});
export const GuestSuggestionsQuerySchema = z.object({
  ownerId: z.uuid(),
  q: z.string().max(60).optional(),
});

const TravelerApiSchema = z.strictObject({
  formerMember: z.literal(true).optional(),
  id: z.uuid(),
  kind: z.enum(TripTravelerKind),
  name: z.string(),
  userId: z.string().optional(),
});
const TripApiSchema = z.strictObject({
  color: z.string(),
  currency: z.string().optional(),
  destinations: z.array(z.strictObject({ countryCode: z.string(), name: z.string() })),
  endDate: DaySchema,
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  owner: z.strictObject({ id: z.string(), type: z.enum(OwnerType) }),
  readOnly: z.boolean(),
  startDate: DaySchema,
  status: z.enum(TripStatus),
  suggestedStatus: z.enum(TripStatus).optional(),
  travelers: z.array(TravelerApiSchema),
});
const TripItemApiSchema = z.strictObject({ item: TripApiSchema });
const TripsApiSchema = z.strictObject({
  counts: z.strictObject({
    cancelled: z.number().int(),
    inProgress: z.number().int(),
    past: z.number().int(),
    upcoming: z.number().int(),
  }),
  items: z.array(TripApiSchema),
  nextCursor: z.string().nullable(),
});
const GuestsApiSchema = z.strictObject({ items: z.array(z.string()) });

export type GuestsApiType = z.infer<typeof GuestsApiSchema>;
export type TripApiType = z.infer<typeof TripApiSchema>;
export type TripItemApiType = z.infer<typeof TripItemApiSchema>;
export type TripsApiType = z.infer<typeof TripsApiSchema>;

export class GuestsOutput extends createZodDto(GuestsApiSchema) {}
export class TripItemOutput extends createZodDto(TripItemApiSchema) {}
export class TripsOutput extends createZodDto(TripsApiSchema) {}
