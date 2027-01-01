import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { NextBookingSchema } from '@api/travel/v1/dto/booking.dto';
import { ItemSchema, LookupsSchema } from '@api/travel/v1/dto/itinerary.dto';
import { DayApiSchema } from '@api/travel/v1/dto/trip-day.dto';
import { TripStatus } from '@travel/domain/enum';
import { HomeMoment, HomePlacement } from '@travel/domain/service/TripHomeMoment';

// Spec 154 section 7. Amounts are BRL cents, shares are basis points. `kind` of a line is an open enum: the client
// ignores the kinds it does not know, so the schema keeps it a string.
const DaySchema = z.iso.date();

export const HomeQuerySchema = z.object({
  ownerIds: z
    .string()
    .optional()
    .transform((value) =>
      value
        ? value
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : undefined,
    ),
  today: DaySchema,
});

const HomeTripSchema = z.strictObject({
  canWrite: z.boolean(),
  color: z.string(),
  currency: z.string().optional(),
  destinations: z.array(
    z.strictObject({ countryCode: z.string(), id: z.uuid(), name: z.string() }),
  ),
  endDate: DaySchema,
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  startDate: DaySchema,
  status: z.enum(TripStatus),
});
const DuringSchema = z.strictObject({
  cityDestinationId: z.uuid(),
  day: DayApiSchema,
  dayNumber: z.number().int(),
  itinerary: z.strictObject({
    items: z.array(ItemSchema),
    moreCount: z.number().int(),
    nextBooking: NextBookingSchema.optional(),
    tomorrowFirst: z
      .strictObject({ name: z.string(), startTime: z.string().optional() })
      .optional(),
  }),
  lookups: z.strictObject({
    bookings: LookupsSchema.shape.bookings,
    places: LookupsSchema.shape.places,
  }),
  totalDays: z.number().int(),
});
const BeforeSchema = z.strictObject({
  daysToStart: z.number().int(),
  lines: z.array(z.looseObject({ kind: z.string() })),
  started: z.boolean(),
});
const AfterSchema = z.strictObject({
  approxMissing: z.number().int(),
  bookingsLeftToPay: z.number().int(),
  budget: z.strictObject({ total: z.number().int(), usedBp: z.number().int() }).nullable(),
  daysSinceEnd: z.number().int(),
  estimatedCount: z.number().int(),
  // Spec 160 FR 24: the settlement line first, only while something is left to settle.
  // Spec 163 FR 21: the closing line comes before it while the closing has pending items.
  lines: z.array(
    z.union([
      z.strictObject({ kind: z.literal('CLOSING'), pendingTotal: z.number().int() }),
      z.strictObject({
        amount: z.number().int(),
        debtor: z.string(),
        debtorName: z.string(),
        householdOwes: z.boolean(),
        kind: z.literal('SETTLEMENT'),
        moreCount: z.number().int(),
      }),
    ]),
  ),
  totalApproxBrl: z.number().int(),
});
const CardSchema = z.strictObject({
  after: AfterSchema.optional(),
  before: BeforeSchema.optional(),
  during: DuringSchema.optional(),
  moment: z.enum(HomeMoment),
  trip: HomeTripSchema,
});
const HomeApiSchema = z.strictObject({
  cards: z.array(CardSchema),
  moreCount: z.number().int(),
  placement: z.enum(HomePlacement).nullable(),
});

export type HomeApiType = z.infer<typeof HomeApiSchema>;
export type HomeCardApiType = z.infer<typeof CardSchema>;

export class TripHomeOutput extends createZodDto(HomeApiSchema) {}
