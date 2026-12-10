import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { CALENDAR_LOCALES } from '@travel/domain/service/TripCalendarLabels';

// Spec 153 section 7.
const LocaleSchema = z.enum(CALENDAR_LOCALES);
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const CreateCalendarFeedBodySchema = z.strictObject({
  includeItinerary: z.boolean().optional(),
  includeTrip: z.boolean().optional(),
  locale: LocaleSchema.optional(),
});
export const UpdateCalendarFeedBodySchema = CreateCalendarFeedBodySchema;
export const CalendarDownloadQuerySchema = z.object({
  itinerary: BooleanQuery.default(true),
  locale: LocaleSchema.default('pt-BR'),
  trip: BooleanQuery.default(true),
});
export const BookingCalendarQuerySchema = z.object({ locale: LocaleSchema.default('pt-BR') });

const FeedSchema = z.strictObject({
  createdAt: z.iso.datetime(),
  id: z.uuid(),
  includeItinerary: z.boolean(),
  includeTrip: z.boolean(),
  lastFetchedAt: z.iso.datetime().nullable(),
  locale: LocaleSchema,
  path: z.string(),
  rotatedAt: z.iso.datetime().nullable(),
});

export type CalendarFeedApiType = z.infer<typeof FeedSchema>;
export type CalendarFeedStateApiType = z.infer<typeof CalendarFeedStateOutput.schema>;

export class CalendarFeedOutput extends createZodDto(z.strictObject({ feed: FeedSchema })) {}
export class CalendarFeedStateOutput extends createZodDto(
  z.strictObject({
    eventCount: z.number().int(),
    feed: FeedSchema.nullable(),
    subscribeTargets: z.strictObject({ google: z.boolean() }),
  }),
) {}
