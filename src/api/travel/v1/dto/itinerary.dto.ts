import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { BookingLookupSchema, NextBookingSchema } from '@api/travel/v1/dto/booking.dto';
import { TripBookingEvent, TripItineraryItemKind, TripPlacePriority } from '@travel/domain/enum';

// Spec 150 section 7. Absent optional fields are omitted (spec 079 style). Write bodies are validated by the use
// cases.
const BooleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const ItineraryQuerySchema = z.object({
  summary: BooleanQuery.optional(),
  today: z.iso.date().optional(),
});

export const ItemSchema = z.strictObject({
  bookingId: z.uuid().optional(),
  endTime: z.string().optional(),
  event: z.enum(TripBookingEvent).optional(),
  id: z.uuid(),
  kind: z.enum(TripItineraryItemKind),
  notes: z.string().optional(),
  placeId: z.uuid().optional(),
  startTime: z.string().optional(),
  title: z.string().optional(),
});
const DayOrderSchema = z.strictObject({ date: z.iso.date(), items: z.array(z.uuid()) });
const CountsSchema = z.strictObject({
  days: z.number().int(),
  items: z.number().int(),
  outside: z.number().int(),
  planned: z.number().int(),
  toSchedule: z.number().int(),
});
const DaySchema = z.strictObject({
  date: z.iso.date(),
  destinationId: z.uuid().optional(),
  items: z.array(ItemSchema),
  number: z.number().int(),
  title: z.string().optional(),
});
const LookupPlaceSchema = z.strictObject({
  address: z.string().optional(),
  categoryId: z.uuid().optional(),
  destinationId: z.uuid().optional(),
  id: z.uuid(),
  mapsUrl: z.string().optional(),
  name: z.string(),
  openingHours: z.string().optional(),
  priority: z.enum(TripPlacePriority),
  visit: z.strictObject({ visitedOn: z.iso.date() }).optional(),
});
const LookupCategorySchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
});
export const LookupsSchema = z.strictObject({
  bookings: z.array(BookingLookupSchema),
  categories: z.array(LookupCategorySchema),
  places: z.array(LookupPlaceSchema),
});
const ItineraryApiSchema = z.strictObject({
  canWrite: z.boolean(),
  counts: CountsSchema,
  dayCounts: z.record(z.string(), z.number().int()).optional(),
  days: z.array(DaySchema).optional(),
  lookups: LookupsSchema,
  nextBooking: NextBookingSchema.optional(),
  outside: z.array(z.strictObject({ date: z.iso.date(), items: z.array(ItemSchema) })).optional(),
  preview: z.array(DaySchema).optional(),
  tomorrowFirst: z.strictObject({ name: z.string(), startTime: z.string().optional() }).optional(),
  toSchedule: z.array(z.uuid()).optional(),
});
const ItemWriteApiSchema = z.strictObject({ day: DayOrderSchema, item: ItemSchema });
const ItemMoveApiSchema = z.strictObject({ days: z.array(DayOrderSchema), item: ItemSchema });
const DayApiSchema = z.strictObject({
  day: z
    .strictObject({
      date: z.iso.date(),
      destinationId: z.uuid().optional(),
      id: z.uuid(),
      title: z.string().optional(),
    })
    .optional(),
});

export type DayApiType = z.infer<typeof DayApiSchema>;
export type DayOrderApiType = z.infer<typeof DayOrderSchema>;
export type ItemMoveApiType = z.infer<typeof ItemMoveApiSchema>;
export type ItemWriteApiType = z.infer<typeof ItemWriteApiSchema>;
export type ItineraryApiType = z.infer<typeof ItineraryApiSchema>;

export class DayOrderOutput extends createZodDto(DayOrderSchema) {}
export class ItemMoveOutput extends createZodDto(ItemMoveApiSchema) {}
export class ItineraryDayOutput extends createZodDto(DayApiSchema) {}
export class ItineraryItemWriteOutput extends createZodDto(ItemWriteApiSchema) {}
export class ItineraryOutput extends createZodDto(ItineraryApiSchema) {}
