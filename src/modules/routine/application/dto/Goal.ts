import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  ClockSchema,
  DaySchema,
  IdSchema,
} from '@routine/application/dto/Routine';

// Spec 191: the amount is checked by the rules (422 GOAL_INVALID SCALE / RANGE), so only its type is checked here.
const AmountSchema = z.number();
const Context = { accessibleOwners: AccessibleOwnersSchema, clock: ClockSchema };

export const AddGoalEntrySchema = z.strictObject({
  ...Context,
  amount: AmountSchema,
  clientId: z.uuid().optional(),
  dueDate: DaySchema,
  taskId: IdSchema,
  userId: IdSchema,
});
export type AddGoalEntryInput = z.input<typeof AddGoalEntrySchema>;
export const DeleteGoalEntrySchema = z.union([
  z.strictObject({ ...Context, entryId: IdSchema, userId: IdSchema }),
  z.strictObject({
    ...Context,
    dueDate: DaySchema,
    last: z.literal(true),
    taskId: IdSchema,
    userId: IdSchema,
  }),
]);
export type DeleteGoalEntryInput = z.input<typeof DeleteGoalEntrySchema>;
export const GetGoalDaySchema = z.strictObject({
  ...Context,
  dueDate: DaySchema,
  taskId: IdSchema,
});
export type GetGoalDayInput = z.input<typeof GetGoalDaySchema>;
// The days an occurrence read needs: the pairs it shows and the marks it already loaded (`taskId|dueDate` -> status).
export const GetGoalDaysSchema = z.strictObject({
  pairs: z.array(z.strictObject({ dueDate: DaySchema, taskId: IdSchema })),
});
export type GetGoalDaysInput = z.input<typeof GetGoalDaysSchema>;
// The history read: ONE statement over [from, to] (the month shown and the last 30 days together); the series is built from the
// due dates of the 30 days and the dates that were skipped.
export const GetGoalSeriesSchema = z.strictObject({
  countFrom: DaySchema,
  currentGoalCents: z.number().int().nullable(),
  dueDates: z.array(DaySchema),
  from: DaySchema,
  skippedDates: z.array(DaySchema),
  taskId: IdSchema,
  to: DaySchema,
  today: DaySchema,
});
export type GetGoalSeriesInput = z.input<typeof GetGoalSeriesSchema>;
// A goal change: today's day takes the new amount (no access check: the task update already did it).
export const SetGoalDayGoalSchema = z.strictObject({
  dueDate: DaySchema,
  goalCents: z.number().int().positive(),
  taskId: IdSchema,
});
export type SetGoalDayGoalInput = z.input<typeof SetGoalDayGoalSchema>;
