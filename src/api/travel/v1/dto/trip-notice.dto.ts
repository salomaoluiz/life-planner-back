import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// Spec 157 section 7: `GET|PUT /travel/trips/:id/notices`.
const TypesSchema = z.strictObject({
  TRAVEL_BOOKING: z.boolean(),
  TRAVEL_BUDGET: z.boolean(),
  TRAVEL_DAY_EXPENSES: z.boolean(),
  TRAVEL_PREPARATION: z.boolean(),
  TRAVEL_STATUS: z.boolean(),
});
const UpcomingSchema = z.strictObject({
  anticipated: z.boolean(),
  bookingId: z.uuid(),
  event: z.enum(['END', 'START']),
  eventLocal: z.string(),
  fireAtLocal: z.string(),
  kind: z.literal('REMINDER'),
  offsetKey: z.string(),
  subtitle: z.string(),
  title: z.string(),
});

export const TripNoticesApiSchema = z.strictObject({
  muted: z.boolean(),
  timeZone: z.string(),
  types: TypesSchema,
  upcoming: z.array(UpcomingSchema),
});
export const TripNoticesBodySchema = z.strictObject({ muted: z.boolean() });

export type TripNoticesApiType = z.infer<typeof TripNoticesApiSchema>;

export class TripNoticesOutput extends createZodDto(TripNoticesApiSchema) {}
