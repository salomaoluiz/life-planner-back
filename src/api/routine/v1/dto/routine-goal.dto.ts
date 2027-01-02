import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { MarkItemApiSchema } from '@api/routine/v1/dto/routine.dto';
import { RoutineGoalUnit } from '@routine/domain/enum';

// Spec 191 section 7: the entries of a goal day. Amounts are JSON numbers with at most 2 decimals; the scale and the range of the
// amount are business rules (422 GOAL_INVALID).
const DaySchema = z.iso.date();

export const GoalDayParamsApiSchema = z.strictObject({ dueDate: DaySchema, taskId: z.uuid() });
export const GoalEntryParamApiSchema = z.strictObject({ entryId: z.uuid() });
export const AddGoalEntryBodyApiSchema = z.strictObject({
  amount: z.number(),
  clientId: z.uuid().optional(),
});

const GoalDayApiSchema = z.strictObject({
  canLog: z.boolean(),
  dueDate: DaySchema,
  entryCount: z.number().int(),
  goal: z.number(),
  lastLoggedAt: z.string().optional(),
  state: z.enum(['IN_PROGRESS', 'DONE', 'SKIPPED', 'PARTIAL', 'EMPTY']),
  taskId: z.uuid(),
  total: z.number(),
  unit: z.enum(RoutineGoalUnit),
  unitLabel: z.string().optional(),
});
const GoalEntryApiSchema = z.strictObject({
  amount: z.number(),
  id: z.uuid(),
  loggedAt: z.string(),
});
const GoalDayViewApiSchema = z.strictObject({
  allowedDates: z.array(DaySchema),
  day: GoalDayApiSchema,
  entries: z.array(GoalEntryApiSchema),
});
// `mark` is the answer of `PUT .../marks/:dueDate` for the DONE this entry created (absent otherwise); `consumption` repeats what it took
// out of the stock (as 186), absent when nothing was taken.
const GoalEntryCreatedApiSchema = z.strictObject({
  consumption: MarkItemApiSchema.shape.consumption.optional(),
  day: GoalDayApiSchema,
  entry: GoalEntryApiSchema,
  mark: MarkItemApiSchema.optional(),
});
const GoalLastDeletedApiSchema = z.strictObject({
  day: GoalDayApiSchema,
  removedEntryId: z.uuid(),
  undoneMark: z.literal(true).optional(),
});
const GoalEntryDeletedApiSchema = z.strictObject({
  day: GoalDayApiSchema,
  undoneMark: z.literal(true).optional(),
});

export type GoalDayApiType = z.infer<typeof GoalDayApiSchema>;
export type GoalDayViewApiType = z.infer<typeof GoalDayViewApiSchema>;
export type GoalEntryApiType = z.infer<typeof GoalEntryApiSchema>;
export type GoalEntryCreatedApiType = z.infer<typeof GoalEntryCreatedApiSchema>;
export type GoalEntryDeletedApiType = z.infer<typeof GoalEntryDeletedApiSchema>;
export type GoalLastDeletedApiType = z.infer<typeof GoalLastDeletedApiSchema>;

export class GoalDayViewOutput extends createZodDto(GoalDayViewApiSchema) {}
export class GoalEntryCreatedOutput extends createZodDto(GoalEntryCreatedApiSchema) {}
export class GoalEntryDeletedOutput extends createZodDto(GoalEntryDeletedApiSchema) {}
export class GoalLastDeletedOutput extends createZodDto(GoalLastDeletedApiSchema) {}
