import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  IconApiSchema,
  IconColorApiSchema,
  NameApiSchema,
  NotesApiSchema,
  OwnerIdApiSchema,
  OwnerTypeApiSchema,
} from '@api/finance/v1/dto/finance-fields';

const MonthApiSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const MAX_TARGET = 10000000000;
const SourceApiSchema = z.strictObject({
  accountId: z.uuid().optional(),
  assetId: z.uuid().optional(),
  cap: z.number().int().min(1).max(MAX_TARGET).nullish(),
  kind: z.enum(['ACCOUNT', 'ASSET']),
  mode: z.enum(['WHOLE_BALANCE', 'SINCE_START']).optional(),
});

// Spec 168 FR 1: the form of a goal; sources 1-10 in the order of the form (the first one is the item destination).
const FormShape = {
  color: IconColorApiSchema.nullish(),
  deadlineMonth: MonthApiSchema,
  icon: IconApiSchema.nullish(),
  itemDay: z.number().int().min(1).max(31).optional(),
  name: NameApiSchema,
  notes: NotesApiSchema.optional(),
  originAccountId: z.uuid().nullish(),
  sources: z.array(SourceApiSchema).max(10),
  target: z.number().int().min(1).max(MAX_TARGET),
};

export const CreateGoalApiSchema = z.strictObject({
  ...FormShape,
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
});
export const PreviewGoalApiSchema = CreateGoalApiSchema.extend({
  goalId: z.uuid().optional(),
  // The preview runs while the form is still being typed.
  name: z.string().optional(),
});
export const UpdateGoalApiSchema = z.strictObject({
  archived: z.boolean().optional(),
  color: FormShape.color,
  deadlineMonth: FormShape.deadlineMonth.optional(),
  icon: FormShape.icon,
  itemDay: FormShape.itemDay,
  name: FormShape.name.optional(),
  notes: FormShape.notes,
  originAccountId: FormShape.originAccountId,
  sources: FormShape.sources.optional(),
  target: FormShape.target.optional(),
});

const StateApiSchema = z.enum(['ON_TRACK', 'AHEAD', 'BEHIND', 'DONE', 'OVERDUE', 'NO_SOURCE']);
const OverlapApiSchema = z.object({
  goalId: z.uuid().optional(),
  name: z.string(),
  sourceId: z.uuid(),
  sourceKind: z.enum(['ACCOUNT', 'ASSET']),
  tripId: z.uuid().optional(),
});
const GoalSourceApiSchema = z.object({
  accountId: z.uuid().optional(),
  archived: z.boolean(),
  assetId: z.uuid().optional(),
  cameIn: z.number().int(),
  cap: z.number().int().optional(),
  counted: z.number().int(),
  id: z.uuid(),
  kind: z.enum(['ACCOUNT', 'ASSET']),
  mode: z.enum(['WHOLE_BALANCE', 'SINCE_START']).optional(),
  name: z.string(),
  rateMissing: z.boolean(),
  value: z.number().int(),
});
const PlanRowApiSchema = z.object({
  amount: z.number().int(),
  month: MonthApiSchema,
  savedAfter: z.number().int(),
});
export const GoalSummaryApiSchema = z.object({
  archived: z.boolean(),
  color: z.string().nullable(),
  current: z
    .object({
      cameIn: z.number().int(),
      item: z
        .object({ id: z.uuid(), status: z.enum(['OPEN', 'RECORDED', 'DISCARDED']) })
        .nullable(),
      left: z.number().int(),
      month: MonthApiSchema,
      needed: z.number().int(),
      skipped: z.boolean(),
    })
    .nullable(),
  deadlineMonth: MonthApiSchema,
  doneMonth: MonthApiSchema.optional(),
  icon: z.string().nullable(),
  id: z.uuid(),
  itemDay: z.number().int(),
  // What is missing to the target (the amount of this month is `current.left`).
  left: z.number().int(),
  monthsLeft: z.number().int(),
  name: z.string(),
  originAccountId: z.uuid().nullable(),
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  percentBp: z.number().int(),
  saved: z.number().int(),
  sources: z.array(GoalSourceApiSchema),
  state: StateApiSchema,
  target: z.number().int(),
});
export const GoalDetailApiSchema = GoalSummaryApiSchema.extend({
  notes: z.string().nullable(),
  overlaps: z.array(OverlapApiSchema),
});
const TripGoalCardApiSchema = z.object({
  color: z.string(),
  deadline: MonthApiSchema,
  icon: z.string(),
  percentBp: z.number().int(),
  perMonth: z.number().int(),
  saved: z.number().int(),
  state: z.enum(['BEHIND', 'DONE', 'ON_TRACK', 'PLAN_ONLY']),
  target: z.number().int(),
  tripId: z.uuid(),
  tripName: z.string(),
});
export const GoalListApiSchema = z.object({
  items: z.array(GoalSummaryApiSchema),
  totals: z.object({
    cameInThisMonth: z.number().int(),
    leftThisMonth: z.number().int(),
    neededThisMonth: z.number().int(),
    openItems: z.number().int(),
    saved: z.number().int(),
    target: z.number().int(),
  }),
  tripGoals: z.array(TripGoalCardApiSchema),
});
export const GoalDetailResponseApiSchema = z.object({
  goal: GoalDetailApiSchema,
  months: z.array(
    z.object({
      cameIn: z.number().int(),
      month: MonthApiSchema,
      needed: z.number().int(),
      skipped: z.boolean(),
    }),
  ),
  plan: z.array(PlanRowApiSchema),
});
export const GoalPreviewApiSchema = z.object({
  counted: z.array(
    z.object({
      archived: z.boolean(),
      counted: z.number().int(),
      id: z.uuid(),
      kind: z.enum(['ACCOUNT', 'ASSET']),
      name: z.string(),
      rateMissing: z.boolean(),
      value: z.number().int(),
    }),
  ),
  left: z.number().int(),
  monthsLeft: z.number().int(),
  neededThisMonth: z.number().int(),
  overlaps: z.array(OverlapApiSchema),
  plan: z.array(PlanRowApiSchema),
  saved: z.number().int(),
});

export type CreateGoalApi = z.infer<typeof CreateGoalApiSchema>;
export type GoalDetailApi = z.infer<typeof GoalDetailApiSchema>;
export type GoalSummaryApi = z.infer<typeof GoalSummaryApiSchema>;
export type PreviewGoalApi = z.infer<typeof PreviewGoalApiSchema>;
export type UpdateGoalApi = z.infer<typeof UpdateGoalApiSchema>;

export class CreateGoalBody extends createZodDto(CreateGoalApiSchema) {}
export class GoalDetailOutput extends createZodDto(GoalDetailApiSchema) {}
export class GoalDetailResponseOutput extends createZodDto(GoalDetailResponseApiSchema) {}
export class GoalListOutput extends createZodDto(GoalListApiSchema) {}
export class GoalPreviewOutput extends createZodDto(GoalPreviewApiSchema) {}
export class PreviewGoalBody extends createZodDto(PreviewGoalApiSchema) {}
export class UpdateGoalBody extends createZodDto(UpdateGoalApiSchema) {}
