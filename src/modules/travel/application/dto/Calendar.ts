import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CALENDAR_LOCALES } from '@travel/domain/service/TripCalendarLabels';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const LocaleSchema = z.enum(CALENDAR_LOCALES);
const OptionsSchema = {
  includeItinerary: z.boolean().optional(),
  includeTrip: z.boolean().optional(),
  locale: LocaleSchema.optional(),
};

export const TripCalendarFeedAccessSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  tripId: IdSchema,
  userId: IdSchema,
});
export type TripCalendarFeedAccessInput = z.input<typeof TripCalendarFeedAccessSchema>;

export const CreateTripCalendarFeedSchema = TripCalendarFeedAccessSchema.extend(OptionsSchema);
export type CreateTripCalendarFeedInput = z.input<typeof CreateTripCalendarFeedSchema>;

export const UpdateTripCalendarFeedSchema = TripCalendarFeedAccessSchema.extend(OptionsSchema);
export type UpdateTripCalendarFeedInput = z.input<typeof UpdateTripCalendarFeedSchema>;

export const ResolveTripCalendarFeedSchema = z.object({ token: z.string().max(200) });
export type ResolveTripCalendarFeedInput = z.input<typeof ResolveTripCalendarFeedSchema>;

export const RecordTripCalendarFetchSchema = z.object({ feedId: IdSchema, now: z.date() });
export type RecordTripCalendarFetchInput = z.input<typeof RecordTripCalendarFetchSchema>;

export const BuildTripCalendarSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  includeItinerary: z.boolean(),
  includeTrip: z.boolean(),
  locale: LocaleSchema,
  maxEvents: z.number().int().min(1).optional(),
  tripId: IdSchema,
});
export type BuildTripCalendarInput = z.input<typeof BuildTripCalendarSchema>;

export const BuildBookingCalendarSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  bookingId: IdSchema,
  locale: LocaleSchema,
});
export type BuildBookingCalendarInput = z.input<typeof BuildBookingCalendarSchema>;
