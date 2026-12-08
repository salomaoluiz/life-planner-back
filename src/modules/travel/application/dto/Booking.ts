import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
function Text(max: number) {
  return z.string().trim().min(1).max(max);
}
const StartSchema = z.object({ date: z.iso.date(), time: TimeSchema.nullable().optional() });
const EndSchema = z.object({ date: z.iso.date(), time: TimeSchema.nullable().optional() });
const TotalSchema = z.object({
  amount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  currency: z.string().length(3),
});
const TravelersSchema = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ all: z.literal(false), ids: z.array(IdSchema).min(1).max(50) }),
]);

const FieldsSchema = {
  address: Text(300).nullable().optional(),
  confirmationCode: Text(40).nullable().optional(),
  destinationId: IdSchema.nullable().optional(),
  end: EndSchema.nullable().optional(),
  flightNumber: Text(12).nullable().optional(),
  from: Text(80).nullable().optional(),
  notes: Text(1000).nullable().optional(),
  payAtProperty: z.boolean().optional(),
  phone: Text(40).nullable().optional(),
  status: z.enum(TripBookingStatus).optional(),
  supplier: Text(80).nullable().optional(),
  to: Text(80).nullable().optional(),
  total: TotalSchema.nullable().optional(),
  travelers: TravelersSchema.optional(),
  url: Text(2000).nullable().optional(),
};

export const GetTripBookingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  kind: z.enum(TripBookingKind).optional(),
  status: z.enum(TripBookingStatus).optional(),
  summary: z.boolean().default(false),
  today: z.iso.date(),
});
export type GetTripBookingsInput = z.input<typeof GetTripBookingsSchema>;

export const GetTripBookingSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type GetTripBookingInput = z.input<typeof GetTripBookingSchema>;

export const CreateTripBookingSchema = z.object({
  ...FieldsSchema,
  accessibleOwners: AccessibleOwnersSchema,
  kind: z.enum(TripBookingKind),
  start: StartSchema,
  title: Text(80),
  tripId: IdSchema,
  userId: IdSchema,
});
export type CreateTripBookingInput = z.input<typeof CreateTripBookingSchema>;

// `kind` is accepted only to refuse a change (400).
export const UpdateTripBookingSchema = z.object({
  ...FieldsSchema,
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  kind: z.enum(TripBookingKind).optional(),
  start: StartSchema.optional(),
  title: Text(80).optional(),
});
export type UpdateTripBookingInput = z.input<typeof UpdateTripBookingSchema>;

export const DeleteTripBookingSchema = GetTripBookingSchema;
export type DeleteTripBookingInput = GetTripBookingInput;

export const AssertBookingLinkableSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  tripId: IdSchema,
});
export type AssertBookingLinkableInput = z.input<typeof AssertBookingLinkableSchema>;
