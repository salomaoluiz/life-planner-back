import { z } from 'zod';

import { GOAL_UNIT_LABEL_MAX, RoutineGoalUnit } from '@routine/domain/enum';

// Spec 191: the pieces of the goal the task views, the occurrences and the history share. Omitted fields are absent, never null.
const DaySchema = z.iso.date();
const UnitSchema = z.enum(RoutineGoalUnit);

// `goal` of a task view: `step` is always present.
export const GoalApiSchema = z.strictObject({
  amount: z.number(),
  step: z.number(),
  unit: UnitSchema,
  unitLabel: z.string().optional(),
});
// The goal of a task as the client sends it (create, update, batch and template tasks). Amount scale, range and label are business
// rules (422 GOAL_INVALID), so only the types are checked.
export const GoalInputApiSchema = z.strictObject({
  amount: z.number(),
  step: z.number().optional(),
  unit: UnitSchema,
  unitLabel: z
    .string()
    .max(GOAL_UNIT_LABEL_MAX * 4)
    .nullable()
    .optional(),
});
// `goal` of an occurrence (day, week, overdue, home) and of a history day: the goal of the day (stored on a past day), the step of
// the task and what was logged.
export const OccurrenceGoalApiSchema = z.strictObject({
  goal: z.number(),
  lastLoggedAt: z.string().optional(),
  step: z.number(),
  total: z.number(),
  unit: UnitSchema,
  unitLabel: z.string().optional(),
});
export const GoalSeriesApiSchema = z.strictObject({
  average: z.number().optional(),
  currentGoal: z.number(),
  days: z.array(
    z.strictObject({
      date: DaySchema,
      goal: z.number().optional(),
      skipped: z.literal(true).optional(),
      total: z.number().optional(),
    }),
  ),
});

export type GoalApiType = z.infer<typeof GoalApiSchema>;
export type GoalSeriesApiType = z.infer<typeof GoalSeriesApiSchema>;
export type OccurrenceGoalApiType = z.infer<typeof OccurrenceGoalApiSchema>;
