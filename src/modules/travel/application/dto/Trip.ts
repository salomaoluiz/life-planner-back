import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  BudgetCategoryRefusal,
  MAX_BUDGET_AMOUNT,
  MAX_BUDGET_LINES,
  MAX_DESTINATIONS,
  MAX_TRAVELERS,
  TripGroup,
  TripStatus,
  TripTravelerKind,
} from '@travel/domain/enum';

const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const DaySchema = z.iso.date();
const NameSchema = z.string().trim().min(1).max(80);
const ColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const IdSchema = z.string().min(1);

const DestinationSchema = z.object({
  countryCode: z.string().length(2),
  // Spec 149: a known id keeps the destination (and the places that point at it) on edit.
  id: IdSchema.optional(),
  name: NameSchema,
});
const TravelerSchema = z.discriminatedUnion('kind', [
  z.object({ id: IdSchema.optional(), kind: z.literal(TripTravelerKind.MEMBER), userId: IdSchema }),
  z.object({
    id: IdSchema.optional(),
    kind: z.literal(TripTravelerKind.GUEST),
    name: z.string().trim().min(1).max(60),
  }),
]);

// Fields both writes share. Business refusals (422) are the use cases' job; the schema only shapes the input.
const FieldsShape = {
  color: ColorSchema.optional(),
  currency: z.string().length(3).nullable().optional(),
  destinations: z.array(DestinationSchema).min(1).max(MAX_DESTINATIONS),
  // Spec 164: idea fields; the domain answers the exact 422 codes (dates, when, duration, estimate, notes).
  durationDays: z.number().nullable().optional(),
  endDate: DaySchema.nullable().optional(),
  estimate: z.object({ amount: z.number(), mode: z.string() }).nullable().optional(),
  // The icon names of the shared catalog, resolved by the API layer only when an icon is sent.
  icon: z.string().min(1).max(64).optional(),
  iconCatalog: z.array(z.string()).optional(),
  name: NameSchema,
  notes: z.string().nullable().optional(),
  startDate: DaySchema.nullable().optional(),
  status: z.enum(TripStatus).optional(),
  // Users that may travel on the target owner (the owner user, or the accepted members of the family).
  memberUserIds: z.array(IdSchema),
  today: DaySchema,
  travelers: z.array(TravelerSchema).max(MAX_TRAVELERS),
  whenMonth: z.number().nullable().optional(),
  whenYear: z.number().nullable().optional(),
};

export const CreateTripSchema = z.object({
  ...FieldsShape,
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: IdSchema,
  ownerType: z.enum(OwnerType),
  userId: IdSchema,
});
export type CreateTripInput = z.input<typeof CreateTripSchema>;

// `memberUserIds` and `today` stay required: they come from the API layer, never from the client.
export const UpdateTripSchema = z
  .object(FieldsShape)
  .partial()
  .extend({
    accessibleOwners: AccessibleOwnersSchema,
    // Spec 164 FR 18: the API passes the finance row count through this callback, called inside the trip lock.
    countExpenseRows: z
      .custom<(tripId: string) => Promise<number>>((value) => typeof value === 'function')
      .optional(),
    id: IdSchema,
    // Spec 146 FR 6: the budget categories the target owner can use (set by the API on a move to a family).
    keepBudgetCategoryIds: z.array(IdSchema).optional(),
    memberUserIds: FieldsShape.memberUserIds,
    ownerId: IdSchema.optional(),
    ownerType: z.enum(OwnerType).optional(),
    // Spec 150 FR 22: move the itinerary together with the dates.
    shiftItinerary: z.boolean().optional(),
    today: FieldsShape.today,
  });
export type UpdateTripInput = z.input<typeof UpdateTripSchema>;

export const GetTripSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  today: DaySchema,
});
export type GetTripInput = z.input<typeof GetTripSchema>;

export const DeleteTripSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type DeleteTripInput = z.input<typeof DeleteTripSchema>;

export const ListTripsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  cursor: z.string().max(200).optional(),
  group: z.enum(TripGroup),
  includeCancelled: z.boolean().default(false),
  ownerId: IdSchema.optional(),
  today: DaySchema,
});
export type ListTripsInput = z.input<typeof ListTripsSchema>;

export const GuestSuggestionsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerId: IdSchema,
  q: z.string().trim().max(60).default(''),
});
export type GuestSuggestionsInput = z.input<typeof GuestSuggestionsSchema>;

export const OwnerPurgeSchema = z.object({
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
export type OwnerPurgeInput = z.input<typeof OwnerPurgeSchema>;

export const ConvertMembersSchema = z.object({
  familyId: IdSchema,
  userId: IdSchema,
});
export type ConvertMembersInput = z.input<typeof ConvertMembersSchema>;

// Spec 144: the trips a list of finance rows refers to (ids come from rows the caller already reads).
export const TripLookupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ids: z.array(IdSchema).max(500),
});
export type TripLookupsInput = z.input<typeof TripLookupsSchema>;

// Spec 144 rule 8: the trip a link or a create names, readable (and writable when `write`) by the caller.
export const AssertTripLinkableSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  write: z.boolean().default(false),
});
export type AssertTripLinkableInput = z.input<typeof AssertTripLinkableSchema>;

// Spec 164 FR 18: the travel blockers of going back to an idea; the finance row count comes from the API layer.
export const GetTripIdeaBlockersSchema = z.object({
  expenses: z.number().int().min(0),
  tripId: IdSchema,
});
export type GetTripIdeaBlockersInput = z.input<typeof GetTripIdeaBlockersSchema>;

// Spec 145 FR 4: the trips whose travel mode is active for the requester.
export const ActiveTravelModeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  userId: IdSchema,
});
export type ActiveTravelModeInput = z.input<typeof ActiveTravelModeSchema>;

// Spec 145 FR 2: turn the mode off or on for the requester on one trip.
export const SetTravelModeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  enabled: z.boolean(),
  id: IdSchema,
  userId: IdSchema,
});
export type SetTravelModeInput = z.input<typeof SetTravelModeSchema>;

// Spec 154 FR 1, 21: the trips of the Home card; `ownerIds` narrows the readable owners (a foreign id is a 403).
export const FindHomeTripsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerIds: z.array(IdSchema).optional(),
  today: DaySchema,
  userId: IdSchema,
});
export type FindHomeTripsInput = z.input<typeof FindHomeTripsSchema>;

// Spec 154 FR 16: dismiss (or bring back) the Home card of a trip for the requester.
export const SetHomeDismissalSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  dismissed: z.boolean(),
  id: IdSchema,
  userId: IdSchema,
});
export type SetHomeDismissalInput = z.input<typeof SetHomeDismissalSchema>;

// Spec 146: the budget of a trip. The API passes the categories the trip owner may use (`allowed`), read in finance.
export const GetTripBudgetSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetTripBudgetInput = z.input<typeof GetTripBudgetSchema>;

export const SetTripBudgetSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  allowed: z.object({
    allowed: z.array(IdSchema),
    refused: z.array(z.object({ categoryId: IdSchema, reason: z.enum(BudgetCategoryRefusal) })),
  }),
  id: IdSchema,
  lines: z
    .array(
      z.object({
        amount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT),
        categoryId: IdSchema,
        inDaily: z.boolean().default(true),
      }),
    )
    .max(MAX_BUDGET_LINES),
  otherAmount: z.number().int().min(1).max(MAX_BUDGET_AMOUNT).nullable(),
  otherInDaily: z.boolean().default(true),
});
export type SetTripBudgetInput = z.input<typeof SetTripBudgetSchema>;

// Spec 148 FR 16 to 18: 2 to 4 different trips, every one readable (404 otherwise, never saying which exist).
export const CompareTripsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ids: z
    .array(IdSchema)
    .transform((ids) => [...new Set(ids)])
    .pipe(z.array(IdSchema).min(2).max(4)),
});
export type CompareTripsInput = z.input<typeof CompareTripsSchema>;

export const ListCompareCandidatesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  cursor: z.string().max(200).optional(),
});
export type ListCompareCandidatesInput = z.input<typeof ListCompareCandidatesSchema>;
