import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  ITINERARY_DAY_TITLE_MAX,
  ITINERARY_NOTE_TITLE_MAX,
  ITINERARY_NOTES_MAX,
  TripItineraryItemKind,
} from '@travel/domain/enum';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: z.string().min(1),
  }),
);
const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const NotesSchema = z.string().trim().max(ITINERARY_NOTES_MAX);
const TitleSchema = z.string().trim().min(1).max(ITINERARY_NOTE_TITLE_MAX);

export const GetItinerarySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
  summary: z.boolean().default(false),
  today: z.iso.date(),
});
export type GetItineraryInput = z.input<typeof GetItinerarySchema>;

// Spec 150 FR 4: PLACE needs `placeId`, NOTE needs `title`.
export const CreateItineraryItemSchema = z
  .object({
    accessibleOwners: AccessibleOwnersSchema,
    day: z.iso.date(),
    endTime: TimeSchema.nullable().optional(),
    kind: z.enum(TripItineraryItemKind),
    notes: NotesSchema.nullable().optional(),
    placeId: IdSchema.optional(),
    position: z.number().int().min(0).optional(),
    startTime: TimeSchema.nullable().optional(),
    title: TitleSchema.optional(),
    tripId: IdSchema,
    userId: IdSchema,
  })
  .refine(
    (input) =>
      input.kind !== TripItineraryItemKind.BOOKING &&
      (input.kind === TripItineraryItemKind.PLACE
        ? input.placeId !== undefined && input.title === undefined
        : input.title !== undefined && input.placeId === undefined),
    { message: 'A PLACE item needs placeId and a NOTE item needs title', path: ['kind'] },
  );
export type CreateItineraryItemInput = z.input<typeof CreateItineraryItemSchema>;

export const UpdateItineraryItemSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  day: z.iso.date().optional(),
  endTime: TimeSchema.nullable().optional(),
  id: IdSchema,
  notes: NotesSchema.nullable().optional(),
  placeId: IdSchema.optional(),
  position: z.number().int().min(0).optional(),
  startTime: TimeSchema.nullable().optional(),
  title: TitleSchema.optional(),
});
export type UpdateItineraryItemInput = z.input<typeof UpdateItineraryItemSchema>;

export const ItineraryItemIdSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: IdSchema,
});
export type ItineraryItemIdInput = z.input<typeof ItineraryItemIdSchema>;

export const ReorderItineraryDaySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  date: z.iso.date(),
  itemIds: z.array(IdSchema).max(40),
  tripId: IdSchema,
});
export type ReorderItineraryDayInput = z.input<typeof ReorderItineraryDaySchema>;

export const SetItineraryDaySchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  date: z.iso.date(),
  destinationId: IdSchema.nullable(),
  title: z.string().trim().min(1).max(ITINERARY_DAY_TITLE_MAX).nullable(),
  tripId: IdSchema,
});
export type SetItineraryDayInput = z.input<typeof SetItineraryDaySchema>;
