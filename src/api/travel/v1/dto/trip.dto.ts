import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  TripDestinationGeoStatus,
  TripEstimateMode,
  TripGroup,
  TripPhase,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';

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
// Spec 164 FR 6: the derived estimate (BRL cents; perDay only when there is a duration).
const EstimateApiSchema = z.strictObject({
  amount: z.number().int(),
  mode: z.enum(TripEstimateMode),
  perDay: z.number().int().optional(),
  perPerson: z.number().int(),
  total: z.number().int(),
});
// Spec 164 FR 9, 21: the idea block of an idea card or detail.
const IdeaApiSchema = z.strictObject({
  durationDays: z.number().int().nullable(),
  estimate: EstimateApiSchema.nullable(),
  placeCount: z.number().int(),
  whenMonth: z.number().int().nullable(),
  whenYear: z.number().int().nullable(),
});
const TripApiSchema = z.strictObject({
  // Spec 163 FR 1, 20: the closing exists today for this trip; `closedAt` once DONE with nothing pending.
  closedAt: z.string().optional(),
  closingAvailable: z.boolean().optional(),
  color: z.string(),
  currency: z.string().optional(),
  destinations: z.array(
    z.strictObject({
      countryCode: z.string(),
      // Spec 158: the city used for the weather.
      geoLabel: z.string().optional(),
      geoStatus: z.enum(TripDestinationGeoStatus),
      id: z.uuid(),
      name: z.string(),
    }),
  ),
  // Spec 164: dates are null on an idea; estimate and notes exist for every status, the idea block only on an idea.
  endDate: DaySchema.nullable(),
  estimate: EstimateApiSchema.nullable(),
  icon: z.string(),
  id: z.uuid(),
  idea: IdeaApiSchema.optional(),
  // Spec 144 rule 15: the rows linked to the trip (only on the detail read).
  linkedCount: z.number().int().optional(),
  name: z.string(),
  notes: z.string().nullable(),
  owner: z.strictObject({ id: z.string(), type: z.enum(OwnerType) }),
  readOnly: z.boolean(),
  startDate: DaySchema.nullable(),
  status: z.enum(TripStatus),
  suggestedStatus: z.enum(TripStatus).optional(),
  // Spec 145 section 7: the requester's travel mode on this trip.
  travelers: z.array(TravelerApiSchema),
  travelMode: z.strictObject({ available: z.boolean(), enabled: z.boolean() }),
});
const TripItemApiSchema = z.strictObject({ item: TripApiSchema });
const TripsApiSchema = z.strictObject({
  counts: z.strictObject({
    cancelled: z.number().int(),
    ideas: z.number().int(),
    inProgress: z.number().int(),
    past: z.number().int(),
    upcoming: z.number().int(),
  }),
  items: z.array(TripApiSchema),
  nextCursor: z.string().nullable(),
});
const GuestsApiSchema = z.strictObject({ items: z.array(z.string()) });
// Spec 145 FR 4: the active travel mode trips of the requester.
const TravelModeApiSchema = z.strictObject({
  defaultTripId: z.uuid().nullable(),
  trips: z.array(
    z.strictObject({
      color: z.string(),
      currency: z.string().nullable(),
      endDate: DaySchema,
      icon: z.string(),
      id: z.uuid(),
      name: z.string(),
      startDate: DaySchema,
    }),
  ),
  // Spec 162 FR 20: the readable wallets of the default trip (the expense form lists them first).
  walletAccountIds: z.array(z.uuid()),
});
export const TravelModeBodySchema = z.strictObject({ enabled: z.boolean() });

export type GuestsApiType = z.infer<typeof GuestsApiSchema>;
export type TravelModeApiType = z.infer<typeof TravelModeApiSchema>;
export type TripApiType = z.infer<typeof TripApiSchema>;
export type TripItemApiType = z.infer<typeof TripItemApiSchema>;
export type TripsApiType = z.infer<typeof TripsApiSchema>;

export class GuestsOutput extends createZodDto(GuestsApiSchema) {}
export class TravelModeOutput extends createZodDto(TravelModeApiSchema) {}
export class TripItemOutput extends createZodDto(TripItemApiSchema) {}
export class TripsOutput extends createZodDto(TripsApiSchema) {}

// Spec 144 section 7: the trip expenses, the link candidates and the link writes.
const GroupTypeSchema = z.enum(TripGroupType);

export const ExpensesQuerySchema = z.object({
  // Spec 151: only the items of a booking, or `NONE` for the ones without booking.
  bookingId: z.union([z.uuid(), z.literal('NONE')]).optional(),
  // Spec 146 FR 18: a budget line id, or `OTHER` for the rows in no line.
  budgetLineId: z.union([z.uuid(), z.literal('OTHER')]).optional(),
  cursor: z.string().max(200).optional(),
  // Spec 147 FR 18: only the items of this day.
  date: DaySchema.optional(),
  // Spec 145 rule 22: only the rows whose BRL amount is still an estimate.
  estimated: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  // Spec 148 FR 20: only the items before, inside or after the trip dates.
  phase: z.enum(TripPhase).optional(),
  today: DaySchema.optional(),
});
export const CandidatesQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  from: DaySchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  source: z.enum(['ALL', 'FAMILY', 'PERSONAL']).default('ALL'),
  to: DaySchema.optional(),
});
export const LinksBodySchema = z.object({
  items: z
    .array(z.object({ groupId: z.uuid(), groupType: GroupTypeSchema }))
    .min(1)
    .max(100),
});
export const UnlinkQuerySchema = z.object({
  scope: z.enum(TripUnlinkScope).optional(),
});

export const ExpenseApiSchema = z.object({
  bookingId: z.string().optional(),
  canOpen: z.boolean(),
  canRemove: z.boolean(),
  categoryId: z.string(),
  currency: z.string(),
  date: DaySchema,
  description: z.string(),
  estimated: z.literal(true).optional(),
  groupId: z.string(),
  groupType: GroupTypeSchema,
  id: z.string(),
  installment: z.object({ count: z.number().int(), number: z.number().int() }).optional(),
  kind: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  occurrence: z.object({ number: z.number().int() }).optional(),
  original: z
    .object({ amount: z.number().int(), currency: z.string(), fxRate: z.string() })
    .optional(),
  outsideTotal: z.literal(true).optional(),
  payer: z.object({ id: z.string(), name: z.string() }).optional(),
  personal: z.literal(true).optional(),
  projected: z.literal(true).optional(),
  sourceName: z.string().optional(),
  value: z.number().int(),
});
const ExpensesApiSchema = z.object({
  // Spec 145 rule 22: the BRL totals beside the per-currency tiles (`totals`).
  approx: z.object({
    approxBrl: z.number().int(),
    approxMissing: z.number().int(),
    estimatedBrl: z.number().int(),
    estimatedCount: z.number().int(),
  }),
  count: z.number().int(),
  items: z.array(ExpenseApiSchema),
  lookups: z.object({
    bookings: z.array(z.object({ id: z.string(), kind: z.string(), title: z.string() })),
    categories: z.array(
      z.object({ color: z.string(), icon: z.string(), id: z.string(), name: z.string() }),
    ),
  }),
  nextCursor: z.string().nullable(),
  totals: z.array(
    z.object({ currency: z.string(), planned: z.number().int(), spent: z.number().int() }),
  ),
});
const CandidatesApiSchema = z.object({
  items: z.array(
    z.object({
      currency: z.string(),
      date: DaySchema,
      description: z.string(),
      frequency: z.object({ interval: z.number().int(), unit: z.string() }).optional(),
      groupId: z.string(),
      groupType: GroupTypeSchema,
      installmentCount: z.number().int().optional(),
      projected: z.literal(true).optional(),
      sourceName: z.string().optional(),
      value: z.number().int(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
const LinkedApiSchema = z.object({ linked: z.number().int() });

export type CandidatesApiType = z.infer<typeof CandidatesApiSchema>;
export type ExpensesApiType = z.infer<typeof ExpensesApiSchema>;
export type LinkedApiType = z.infer<typeof LinkedApiSchema>;

export class TripCandidatesOutput extends createZodDto(CandidatesApiSchema) {}
export class TripExpensesOutput extends createZodDto(ExpensesApiSchema) {}
export class TripLinkedOutput extends createZodDto(LinkedApiSchema) {}
