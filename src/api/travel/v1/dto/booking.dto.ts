import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { TripGroupType } from '@finance/domain/entity/TripLink';
import { TripBookingEvent, TripBookingKind, TripBookingStatus } from '@travel/domain/enum';

// Spec 151 section 7. Absent optional fields are omitted (spec 079 style). Write bodies are validated by the use cases.
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const BookingsQuerySchema = z.object({
  kind: z.enum(TripBookingKind).optional(),
  status: z.enum(TripBookingStatus).optional(),
  summary: BooleanQuery.optional(),
  today: z.iso.date().optional(),
});
export const BookingCandidatesQuerySchema = z.object({
  cursor: z.string().optional(),
  from: z.iso.date().optional(),
  q: z.string().optional(),
  source: z.enum(['ALL', 'FAMILY', 'PERSONAL']).default('ALL'),
  to: z.iso.date().optional(),
});
export const BookingLinksBodySchema = z.object({
  items: z
    .array(z.object({ groupId: z.string().min(1), groupType: z.enum(TripGroupType) }))
    .min(1)
    .max(20),
});

const WhenSchema = z.strictObject({ date: z.iso.date(), time: z.string().optional() });
const PaymentsSchema = z.strictObject({
  approx: z.boolean(),
  count: z.number().int(),
  leftToPay: z.number().int().optional(),
  paid: z.number().int(),
  scheduled: z.number().int(),
});
const BookingSchema = z.strictObject({
  address: z.string().optional(),
  attachmentCount: z.number().int().optional(),
  confirmationCode: z.string().optional(),
  destinationId: z.uuid().optional(),
  end: WhenSchema.optional(),
  flightNumber: z.string().optional(),
  from: z.string().optional(),
  id: z.uuid(),
  itineraryDays: z.array(z.number().int()),
  kind: z.enum(TripBookingKind),
  notes: z.string().optional(),
  outsideTrip: z.boolean(),
  payAtProperty: z.boolean(),
  payments: PaymentsSchema,
  phone: z.string().optional(),
  start: WhenSchema,
  status: z.enum(TripBookingStatus),
  supplier: z.string().optional(),
  title: z.string(),
  to: z.string().optional(),
  total: z.strictObject({ amount: z.number().int(), currency: z.string() }).optional(),
  travelers: z.union([
    z.strictObject({ all: z.literal(true) }),
    z.strictObject({ all: z.literal(false), ids: z.array(z.uuid()) }),
  ]),
  url: z.string().optional(),
});
const TotalsSchema = z.strictObject({
  approx: z.boolean(),
  count: z.number().int(),
  leftToPayBrl: z.number().int(),
  paidBrl: z.number().int(),
  payAtProperty: z.number().int(),
  toBook: z.number().int(),
  totalBrl: z.number().int(),
});
const BookingsApiSchema = z.strictObject({
  canWrite: z.boolean(),
  items: z.array(BookingSchema).optional(),
  preview: z.array(BookingSchema).optional(),
  totals: TotalsSchema,
});
const PaymentItemSchema = z.strictObject({
  approx: z.boolean(),
  canUnlink: z.boolean(),
  currency: z.string(),
  date: z.iso.date(),
  description: z.string(),
  groupId: z.string(),
  groupType: z.enum(TripGroupType),
  installmentCount: z.number().int().optional(),
  payerName: z.string().optional(),
  projected: z.boolean().optional(),
  readOnly: z.boolean(),
  state: z.enum(['PAID', 'SCHEDULED']),
  value: z.number().int(),
  valueInBooking: z.number().int(),
});
const BookingDetailApiSchema = z.strictObject({
  canWrite: z.boolean(),
  item: BookingSchema,
  payments: z.array(PaymentItemSchema),
});
const BookingWriteApiSchema = z.strictObject({ item: BookingSchema });
const CandidateSchema = z.strictObject({
  currency: z.string(),
  date: z.iso.date(),
  description: z.string(),
  frequency: z.strictObject({ interval: z.number().int(), unit: z.string() }).optional(),
  groupId: z.string(),
  groupType: z.enum(TripGroupType),
  installmentCount: z.number().int().optional(),
  inTrip: z.boolean(),
  projected: z.boolean().optional(),
  sourceName: z.string().optional(),
  value: z.number().int(),
});
const BookingCandidatesApiSchema = z.strictObject({
  items: z.array(CandidateSchema),
  nextCursor: z.string().nullable(),
});
const BookingLinkedApiSchema = z.strictObject({
  addedToTrip: z.number().int(),
  linked: z.number().int(),
});
// Itinerary lookups of the bookings that booking items point at.
export const BookingLookupSchema = z.strictObject({
  attachmentCount: z.number().int().optional(),
  confirmationCode: z.string().optional(),
  flightNumber: z.string().optional(),
  from: z.string().optional(),
  id: z.uuid(),
  kind: z.enum(TripBookingKind),
  leftToPay: z.number().int().optional(),
  status: z.enum(TripBookingStatus),
  title: z.string(),
  to: z.string().optional(),
});
export const NextBookingSchema = z.strictObject({
  bookingId: z.uuid(),
  date: z.iso.date(),
  event: z.enum(TripBookingEvent),
  time: z.string().optional(),
});

export type BookingApiType = z.infer<typeof BookingSchema>;
export type BookingCandidatesApiType = z.infer<typeof BookingCandidatesApiSchema>;
export type BookingDetailApiType = z.infer<typeof BookingDetailApiSchema>;
export type BookingLinkedApiType = z.infer<typeof BookingLinkedApiSchema>;
export type BookingLookupApiType = z.infer<typeof BookingLookupSchema>;
export type BookingsApiType = z.infer<typeof BookingsApiSchema>;
export type BookingWriteApiType = z.infer<typeof BookingWriteApiSchema>;
export type NextBookingApiType = z.infer<typeof NextBookingSchema>;

export class BookingCandidatesOutput extends createZodDto(BookingCandidatesApiSchema) {}
export class BookingDetailOutput extends createZodDto(BookingDetailApiSchema) {}
export class BookingLinkedOutput extends createZodDto(BookingLinkedApiSchema) {}
export class BookingsOutput extends createZodDto(BookingsApiSchema) {}
export class BookingWriteOutput extends createZodDto(BookingWriteApiSchema) {}
