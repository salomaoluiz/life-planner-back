import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripGroupType, TripUnlinkScope } from '@finance/domain/entity/TripLink';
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
  // Spec 144 rule 15: the rows linked to the trip (only on the detail read).
  linkedCount: z.number().int().optional(),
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

// Spec 144 section 7: the trip expenses, the link candidates and the link writes.
const GroupTypeSchema = z.enum(TripGroupType);

export const ExpensesQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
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

const ExpenseApiSchema = z.object({
  canOpen: z.boolean(),
  canRemove: z.boolean(),
  categoryId: z.string(),
  currency: z.string(),
  date: DaySchema,
  description: z.string(),
  groupId: z.string(),
  groupType: GroupTypeSchema,
  id: z.string(),
  installment: z.object({ count: z.number().int(), number: z.number().int() }).optional(),
  kind: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  occurrence: z.object({ number: z.number().int() }).optional(),
  outsideTotal: z.literal(true).optional(),
  payer: z.object({ id: z.string(), name: z.string() }).optional(),
  personal: z.literal(true).optional(),
  projected: z.literal(true).optional(),
  sourceName: z.string().optional(),
  value: z.number().int(),
});
const ExpensesApiSchema = z.object({
  count: z.number().int(),
  items: z.array(ExpenseApiSchema),
  lookups: z.object({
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

export class CandidatesOutput extends createZodDto(CandidatesApiSchema) {}
export class ExpensesOutput extends createZodDto(ExpensesApiSchema) {}
export class LinkedOutput extends createZodDto(LinkedApiSchema) {}
