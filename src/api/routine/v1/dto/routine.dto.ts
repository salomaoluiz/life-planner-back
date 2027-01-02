import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CommentApiSchema,
  OccurrenceCommentsApiSchema,
} from '@api/routine/v1/dto/routine-comment.dto';
import {
  GoalApiSchema,
  GoalSeriesApiSchema,
  OccurrenceGoalApiSchema,
} from '@api/routine/v1/dto/routine-goal-shared.dto';
import {
  HistoryAction,
  HistoryDayKind,
  HistoryOffScheduleReason,
  HistoryPeriod,
  MissedBy,
  OccurrenceStateValue,
  RecurrenceUnit,
  ReportFilter,
  ReportKind,
  ReportPersonKind,
  ReportRelation,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineSkipReasonKey,
  RoutineStockMode,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTimeKind,
  RoutineTurnOverrideSource,
  RoutineWeekPersonKind,
  SKIP_BATCH_MAX,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const DaySchema = z.iso.date();
const BooleanQuery = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

// Spec 173 section 7. Write bodies are validated by the use cases; these schemas shape the query string and the
// responses.
export const ListQuerySchema = z.object({
  archived: BooleanQuery,
  cursor: z.string().max(300).optional(),
  ownerId: z.uuid().optional(),
});

// Spec 174: `GET /routines/day`.
export const DayQueryApiSchema = z.object({
  date: DaySchema.optional(),
  ownerId: z.uuid().optional(),
});

// Spec 182: `GET /routines/tasks/:taskId/history?month=YYYY-MM&period=30D|90D|12M`.
export const TaskHistoryQueryApiSchema = z.strictObject({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  period: z.enum(HistoryPeriod).optional(),
});
// Spec 179: `GET /routines/overdue`.
export const OverdueQueryApiSchema = z.strictObject({ ownerId: z.uuid().optional() });
// Spec 181: `GET /routines/home?ownerIds=<uuid>,<uuid>`: comma separated, trimmed, duplicates removed, 1 to 50 uuids.
export const HOME_OWNER_IDS_MAX = 50;
export const HomeQueryApiSchema = z.strictObject({
  ownerIds: z
    .string()
    .transform((value) => [...new Set(value.split(',').map((id) => id.trim()))])
    .pipe(z.array(z.uuid()).min(1).max(HOME_OWNER_IDS_MAX))
    .optional(),
});
// Spec 179: `POST /routines/tasks/:taskId/marks/skip-batch` (the count and the dates are checked here: 1 to 14, distinct).
export const SkipBatchBodyApiSchema = z
  .strictObject({
    dueDates: z.array(DaySchema).min(1).max(SKIP_BATCH_MAX),
    reason: z.string().nullable().optional(),
    reasonKey: z.enum(RoutineSkipReasonKey).nullable().optional(),
  })
  .refine((body) => new Set(body.dueDates).size === body.dueDates.length, {
    message: 'dueDates must be distinct',
    path: ['dueDates'],
  });

// Spec 177: the query strings and the strict bodies of the swap routes (the rules live in the use cases).
export const SwapRequestsQueryApiSchema = z.object({ familyId: z.uuid().optional() });
export const SwapOptionsQueryApiSchema = z.object({ familyId: z.uuid(), userId: z.uuid() });
export const TaskTurnsQueryApiSchema = z.object({
  from: DaySchema.optional(),
  to: DaySchema.optional(),
});
export const OccurrenceDateParamApiSchema = DaySchema;
export const CreateSwapRequestBodyApiSchema = z.strictObject({
  dueDate: DaySchema,
  kind: z.enum(RoutineSwapKind),
  message: z.string().max(2000).nullable().optional(),
  swapDueDate: DaySchema.nullable().optional(),
  swapTaskId: z.uuid().nullable().optional(),
  targetUserId: z.uuid().nullable().optional(),
  taskId: z.uuid(),
});
export const SetOwnerBodyApiSchema = z.strictObject({
  reason: z.string().max(2000).nullable().optional(),
  userId: z.uuid(),
});

// Spec 178: `GET /routines/week` (`week` must be a Monday: 422 WEEK_NOT_MONDAY; `ownerId` is a family id or the user id).
export const WeekQueryApiSchema = z.strictObject({
  ownerId: z.uuid().optional(),
  week: DaySchema.optional(),
});

// Spec 183: `GET /routines/report` (`start` is a Monday or a 1st: 422 PERIOD_START_INVALID; `ownerId` is ALL, PERSONAL or a family id).
const ReportOwnerSchema = z.union([z.enum(['ALL', 'PERSONAL']), z.uuid()]);
export const ReportQueryApiSchema = z.strictObject({
  ownerId: ReportOwnerSchema.default('ALL'),
  period: z.enum(ReportKind).default(ReportKind.WEEK),
  start: DaySchema.optional(),
});
export const PersonReportQueryApiSchema = ReportQueryApiSchema.extend({
  filter: z.enum(ReportFilter).default(ReportFilter.ALL),
});
// `userKey` is a user id or the `formerKey` of a former member card.
export const PersonReportParamApiSchema = z.strictObject({ userKey: z.string().min(1).max(64) });

// Spec 176: `GET /routines/balance`.
export const BalanceQueryApiSchema = z.object({
  familyId: z.uuid(),
  week: DaySchema.optional(),
});

export const FrequencyApiSchema = z.union([
  z.strictObject({
    interval: z.number().int(),
    kind: z.literal(RoutineFrequencyKind.INTERVAL),
    unit: z.literal(RecurrenceUnit.WEEK),
    weekdays: z.array(z.number().int()),
  }),
  z.strictObject({
    interval: z.number().int(),
    kind: z.literal(RoutineFrequencyKind.INTERVAL),
    unit: z.enum([RecurrenceUnit.DAY, RecurrenceUnit.MONTH, RecurrenceUnit.YEAR]),
  }),
  z.strictObject({
    kind: z.literal(RoutineFrequencyKind.TIMES_PER_WEEK),
    timesPerWeek: z.number().int(),
  }),
  z.strictObject({ kind: z.literal(RoutineFrequencyKind.ONCE) }),
]);
export const TimeApiSchema = z.union([
  z.strictObject({ kind: z.literal(RoutineTimeKind.EXACT), time: z.string() }),
  z.strictObject({
    kind: z.literal(RoutineTimeKind.PERIOD),
    period: z.enum(RoutineDayPeriod),
  }),
  z.strictObject({ kind: z.literal(RoutineTimeKind.ANY) }),
]);
// Spec 175: only the anchor is stored; the turn of a date is computed (here and in the client mirror).
const RotationViewApiSchema = z.strictObject({
  anchorDate: DaySchema,
  anchorPosition: z.number().int(),
  memberIds: z.array(z.string()),
  unit: z.enum(RoutineRotationUnit),
});
// Spec 185: a room as the reads carry it (only the rooms in use) and the computed maintenance choice of a task.
export const RoomRefApiSchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  position: z.number().int(),
});
export const MaintenanceStateApiSchema = z.strictObject({
  automatic: z.boolean(),
  value: z.boolean(),
});
// Spec 186: a stock item a task takes out when it is done. Quantities are decimal strings with 3 places; `state` is the stock state of
// the link (`PAUSED`: the item unit changed after the link was saved) and `timesLeft` how many times the item still covers the task.
const StockUnitApiSchema = z.enum(['kilogram', 'liter', 'unit']);
const StockLinkBase = {
  description: z.string(),
  itemId: z.string(),
  quantity: z.string(),
  state: z.enum(['LOW', 'OK', 'OUT', 'PAUSED']),
  stockQuantity: z.string(),
  timesLeft: z.number().int(),
  unit: StockUnitApiSchema,
};
export const StockLinkApiSchema = z.strictObject({
  ...StockLinkBase,
  forecastEmptyDate: DaySchema.nullable(),
});
export const StockLinkLiteApiSchema = z.strictObject(StockLinkBase);
// Home: only the items that are low or out (the badge).
export const StockLinkHomeApiSchema = z.strictObject({
  itemId: z.string(),
  state: z.enum(['LOW', 'OUT']),
});
const StockConsumptionApiSchema = z.strictObject({
  consumed: z.string(),
  description: z.string(),
  fromExpiredLot: z.boolean(),
  itemId: z.string(),
  outOfStock: z.boolean(),
  remaining: z.string(),
  requested: z.string(),
  skipped: z.enum(['MISSING', 'PAUSED', 'USER']).optional(),
  unit: StockUnitApiSchema,
});
const StockRestoredApiSchema = z.strictObject({
  description: z.string(),
  itemId: z.string(),
  quantity: z.string(),
  unit: StockUnitApiSchema,
});
export const RoutineApiSchema = z.strictObject({
  archivedAt: z.string().nullable(),
  assigneeIds: z.array(z.string()),
  color: z.string(),
  description: z.string().nullable(),
  icon: z.string(),
  id: z.uuid(),
  name: z.string(),
  // The name of a personal owner is "": the client shows "Personal".
  owner: z.strictObject({ id: z.string(), name: z.string(), type: z.enum(OwnerType) }),
  readOnly: z.boolean(),
  taskCount: z.number().int(),
  taskPreview: z.array(z.string()),
});
// Spec 188: the expense plan of a task (a finance recurrence the task drives). Write bodies are validated here (`expensePlan` is
// peeled off the task body before the task use cases see it).
const EXPENSE_VALUE_MAX = 2147483647;
export const ExpensePlanBodyApiSchema = z
  .strictObject({
    accountId: z.uuid().optional(),
    categoryId: z.uuid(),
    creditCardId: z.uuid().optional(),
    description: z.string().trim().min(1).max(120).optional(),
    notes: z.string().max(1000).nullable().optional(),
    tagIds: z.array(z.uuid()).max(10).optional(),
    value: z.number().int().min(1).max(EXPENSE_VALUE_MAX),
  })
  .refine((plan) => (plan.accountId === undefined) !== (plan.creditCardId === undefined), {
    message: 'Send either accountId or creditCardId',
  });
export const EXPENSE_ENDED_REASONS = [
  'SOURCE_ARCHIVED',
  'OWNER_MOVED',
  'PLAN_REMOVED',
  'TASK_ARCHIVED',
  'ROUTINE_ARCHIVED',
] as const;
const ExpensePlanApiSchema = z.strictObject({
  accountId: z.uuid().nullable(),
  categoryId: z.uuid(),
  creditCardId: z.uuid().nullable(),
  currency: z.string(),
  description: z.string(),
  endedReason: z.enum(EXPENSE_ENDED_REASONS).optional(),
  nextDate: DaySchema.nullable(),
  notes: z.string().nullable(),
  recurrenceId: z.uuid(),
  status: z.enum(['ACTIVE', 'ENDED']),
  tagIds: z.array(z.uuid()),
  value: z.number().int(),
});
// What the reads carry on each task view (no new query param, no extra payload beyond the chip).
const ExpensePlanSummaryApiSchema = z.strictObject({
  currency: z.string(),
  status: z.enum(['ACTIVE', 'ENDED']),
  value: z.number().int(),
});
// What a DONE mark created (absent when none was created or an already real row was reused).
const ExpenseCreatedApiSchema = z.strictObject({
  currency: z.string(),
  date: DaySchema,
  rowId: z.uuid(),
  value: z.number().int(),
});
export const TaskApiSchema = z.strictObject({
  archivedAt: z.string().nullable(),
  assigneeIds: z.array(z.string()),
  assignmentMode: z.enum(RoutineAssignmentMode),
  endDate: DaySchema.nullable(),
  // Spec 188: the plan the task drives (null without one).
  expensePlan: ExpensePlanApiSchema.nullable(),
  frequency: FrequencyApiSchema,
  // Spec 191: the daily quantity goal (absent without one).
  goal: GoalApiSchema.optional(),
  id: z.uuid(),
  // Spec 185: the "last done before" day of a task counting from the last time done with no mark yet.
  lastDoneBefore: DaySchema.nullable(),
  // The computed choice (the stored one wins; without it, automatic).
  maintenance: MaintenanceStateApiSchema,
  name: z.string(),
  // Spec 185: the open date of a task counting from the last time done (null for a calendar task).
  nextDueDate: DaySchema.nullable(),
  notes: z.string().nullable(),
  roomId: z.uuid().nullable(),
  rotation: RotationViewApiSchema.nullable(),
  routineId: z.uuid(),
  scheduleMode: z.enum(RoutineScheduleMode),
  // Spec 182: the day the due dates last changed (frequency or start date edit); the history counts from here.
  scheduleChangedOn: DaySchema.nullable(),
  startDate: DaySchema,
  // Spec 186: the items the task takes out (with the forecast date) and when.
  stockItems: z.array(StockLinkApiSchema),
  stockMode: z.enum(RoutineStockMode),
  time: TimeApiSchema,
  // Spec 176: effort 1-5 (default 2).
  weight: z.number().int(),
});
// Spec 174: tasks of the detail carry the marks a delete would take with them.
// Spec 182: the streak and the 30 day rate chips (null for a ONCE task).
const TaskDetailApiSchema = TaskApiSchema.extend({
  // Spec 190: the comments of the task, 0 when none.
  commentCount: z.number().int(),
  // Spec 187: the finance rows linked to the task (the delete confirmation says they move to the routine).
  history: z
    .strictObject({
      rate30: z.number().int().nullable(),
      streak: z.number().int(),
      streakCapped: z.boolean(),
    })
    .nullable(),
  linkedExpenseCount: z.number().int(),
  markCount: z.number().int(),
});
const MarkApiSchema = z.strictObject({
  doneById: z.string().nullable(),
  doneOn: DaySchema,
  id: z.uuid(),
  markedAt: z.string(),
  markedById: z.string().nullable(),
  // Spec 185: the free note of a DONE mark (<= 200 characters).
  note: z.string().nullable(),
  skipReason: z.string().nullable(),
  skipReasonKey: z.enum(RoutineSkipReasonKey).nullable(),
  status: z.enum(RoutineMarkStatus),
  turnUserId: z.string().nullable(),
  // Spec 176: the task weight stored with the mark (null: personal or older mark).
  weight: z.number().int().nullable(),
});
// Spec 177: the per-date override of the owner and the viewer's outgoing request on the occurrence (main side).
const OccurrenceOverrideApiSchema = z.strictObject({
  changedById: z.string().nullable(),
  previousUserId: z.string().nullable(),
  source: z.enum(RoutineTurnOverrideSource),
  userId: z.string(),
});
const OccurrenceRequestApiSchema = z.strictObject({
  expiresAt: z.string(),
  id: z.uuid(),
  kind: z.enum(RoutineSwapKind),
  nobodyLeft: z.boolean().optional(),
  refusedById: z.string().nullable().optional(),
  status: z.enum(RoutineSwapStatus),
  targetUserId: z.string().nullable(),
});
const OccurrenceApiSchema = z.strictObject({
  canRequest: z.boolean(),
  // Spec 190: the comments of the occurrence (absent when there are none).
  comments: OccurrenceCommentsApiSchema.optional(),
  dueDate: DaySchema,
  // Spec 188: the planned value chip (null without a plan).
  expensePlan: ExpensePlanSummaryApiSchema.nullable(),
  // Spec 191: the goal of the day and what was logged (goal tasks only).
  goal: OccurrenceGoalApiSchema.optional(),
  // Spec 185: the effective maintenance flag of the task (the Today badge).
  maintenance: z.boolean(),
  mark: MarkApiSchema.nullable(),
  // Spec 179 (additive): the day the unmarked INTERVAL occurrence turns MISSED, so the client flips it at midnight.
  missedOn: DaySchema.nullable(),
  override: OccurrenceOverrideApiSchema.nullable(),
  // Spec 177 FR 1: the stored turn of a mark first, else the override, the rotation turn or the single assignee.
  ownerUserId: z.string().nullable(),
  // Spec 189: the points of a family occurrence with points on (the stored ones when marked); absent otherwise.
  points: z.number().int().optional(),
  request: OccurrenceRequestApiSchema.nullable(),
  // Spec 185: the room of the task.
  roomId: z.uuid().nullable(),
  routineId: z.uuid(),
  state: z.enum(OccurrenceStateValue),
  // Spec 186: the items of the task and when they are taken out.
  stockItems: z.array(StockLinkLiteApiSchema),
  stockMode: z.enum(RoutineStockMode),
  task: z.strictObject({
    assigneeIds: z.array(z.string()),
    // Spec 175 (additive): the mode, the rotation unit and the next due day of a rotation by occurrence.
    assignmentMode: z.enum(RoutineAssignmentMode),
    frequencyKind: z.enum(RoutineFrequencyKind),
    name: z.string(),
    rotationNext: z.strictObject({ date: DaySchema, userId: z.string() }).nullable(),
    rotationUnit: z.enum(RoutineRotationUnit).nullable(),
    time: TimeApiSchema,
    // Spec 177 (additive): the effort, so the change-owner modal can show the planned load before and after.
    weight: z.number().int(),
  }),
  taskId: z.uuid(),
  turnUserId: z.string().nullable(),
  week: z.strictObject({ done: z.number().int(), target: z.number().int() }).nullable(),
});
const RoutineRefApiSchema = z.strictObject({
  color: z.string(),
  icon: z.string(),
  name: z.string(),
  owner: z.strictObject({ id: z.string(), name: z.string(), type: z.enum(OwnerType) }),
  readOnly: z.boolean(),
});
// Spec 179: "X did not do the last N times" (dueDates newest first, at most 5; count is the real one).
const AlertApiSchema = z.strictObject({
  count: z.number().int(),
  dueDates: z.array(DaySchema).max(5),
  routineId: z.uuid(),
  taskId: z.uuid(),
  taskName: z.string(),
  userId: z.string(),
});
const DayApiSchema = z.strictObject({
  date: DaySchema,
  items: z.array(OccurrenceApiSchema),
  // Spec 179: only OVERDUE, oldest first, at most 5; `previousTotal` counts them all.
  previous: z.array(OccurrenceApiSchema),
  previousTotal: z.number().int(),
  // Spec 185: the rooms in use by the returned items, ordered by position.
  rooms: z.array(RoomRefApiSchema),
  routines: z.record(z.string(), RoutineRefApiSchema),
  summary: z.strictObject({
    done: z.number().int(),
    due: z.number().int(),
    // Spec 177: OPEN, not expired requests the viewer can accept or refuse.
    incomingRequests: z.number().int(),
    // Spec 189 FR 22: open reward requests of other members of families with points on (absent when none has points on).
    pointsRequestsToAnswer: z.number().int().optional(),
    // Spec 185: tasks flagged as maintenance with an OVERDUE occurrence in the loaded data (the menu badge).
    maintenanceOverdue: z.number().int(),
    // Spec 179: the viewer's own OVERDUE occurrences (the badge of the Today item), today's late ones included.
    myOverdue: z.number().int(),
    skipped: z.number().int(),
  }),
  // Additive to the spec contract: the user's time zone, so the client can recompute OVERDUE every minute.
  timeZone: z.string(),
  today: DaySchema,
  upcoming: z.array(OccurrenceApiSchema),
  weekGoals: z.array(OccurrenceApiSchema),
});
// Spec 181: the Home card. Ids, names of tasks and routines and counts only (no person names, no e-mails).
const HomeApiSchema = z.strictObject({
  hasRoutines: z.boolean(),
  pending: z.array(
    z.strictObject({
      anyMember: z.boolean(),
      dayPeriod: z.enum(RoutineDayPeriod).nullable(),
      dueDate: DaySchema,
      // Spec 188: the planned value chip (the Home row may hide it).
      expensePlan: ExpensePlanSummaryApiSchema.nullable(),
      // Spec 191: the goal of the day and what was logged (goal tasks only).
      goal: OccurrenceGoalApiSchema.optional(),
      name: z.string(),
      ownerUserId: z.string().nullable(),
      // Spec 189: what marking the row earns (a family task with points on).
      points: z.number().int().optional(),
      roomId: z.uuid().nullable(),
      routineId: z.string(),
      state: z.enum(['PENDING', 'OVERDUE']),
      // Spec 186: the low or out items of the task.
      stockItems: z.array(StockLinkHomeApiSchema),
      stockMode: z.enum(RoutineStockMode),
      taskId: z.string(),
      timeKind: z.enum(RoutineTimeKind),
      timeOfDay: z.string().nullable(),
    }),
  ),
  pendingTotal: z.number().int(),
  // Spec 189 FR 24: the goal line and the requests to answer; absent when no readable family has points on.
  points: z
    .strictObject({
      families: z.array(
        z.strictObject({
          familyId: z.string(),
          goal: z
            .strictObject({
              earned: z.number().int(),
              points: z.number().int(),
              reached: z.boolean(),
              reward: z.string(),
            })
            .optional(),
        }),
      ),
      requestsToAnswer: z.number().int(),
    })
    .optional(),
  rooms: z.array(RoomRefApiSchema),
  routines: z.record(
    z.string(),
    z.strictObject({ color: z.string(), icon: z.string(), name: z.string() }),
  ),
  summary: z.strictObject({
    done: z.number().int(),
    due: z.number().int(),
    incomingRequests: z.number().int(),
    myOverdue: z.number().int(),
    skipped: z.number().int(),
    tomorrowDue: z.number().int(),
  }),
  timeZone: z.string(),
  today: DaySchema,
  weekGoals: z.array(
    z.strictObject({
      done: z.number().int(),
      name: z.string(),
      routineId: z.string(),
      target: z.number().int(),
      taskId: z.string(),
    }),
  ),
  weekGoalsTotal: z.number().int(),
});
// Spec 178: the week grid. `items` are the day occurrences plus the row that holds each one (null = "No fixed owner").
const WeekApiSchema = z.strictObject({
  // Spec 179: turn alerts relative to today, whatever week is viewed.
  alerts: z.array(AlertApiSchema),
  days: z.array(DaySchema),
  items: z.array(OccurrenceApiSchema.extend({ rowUserId: z.string().nullable() })),
  people: z.array(
    z.strictObject({
      kind: z.enum(RoutineWeekPersonKind),
      name: z.string(),
      userId: z.string(),
    }),
  ),
  rooms: z.array(RoomRefApiSchema),
  routines: z.record(z.string(), RoutineRefApiSchema),
  // True when the selection holds at least one family: the client shows the "No fixed owner" row only then.
  showUnassigned: z.boolean(),
  timeZone: z.string(),
  today: DaySchema,
  week: DaySchema,
  weekGoals: z.array(
    z.strictObject({
      done: z.number().int(),
      // Spec 179: `target - done` (never below 0) once the week ended, else null.
      missed: z.number().int().nullable(),
      routineId: z.uuid(),
      rowUserId: z.string().nullable(),
      target: z.number().int(),
      task: z.strictObject({
        frequencyKind: z.literal(RoutineFrequencyKind.TIMES_PER_WEEK),
        name: z.string(),
      }),
      taskId: z.uuid(),
    }),
  ),
});
// Spec 183: the summary report. Numbers only, no per-occurrence list; names come from the user records (id and name, never an
// e-mail), a former member has neither an id nor a name (`formerKey` identifies the card).
const ReportRateApiSchema = z.number().int().nullable();
const ReportCountsApiSchema = z.strictObject({
  done: z.number().int(),
  missed: z.number().int(),
  rate: ReportRateApiSchema,
  skipped: z.number().int(),
});
const ReportPersonApiSchema = z.strictObject({
  coveredByOthers: z.number().int().nullable(),
  coveredOthers: z.number().int().nullable(),
  done: z.number().int(),
  formerKey: z.string().optional(),
  kind: z.enum(ReportPersonKind),
  load: z.number().int().nullable(),
  missed: z.number().int(),
  name: z.string().nullable(),
  ownDone: z.number().int(),
  rate: ReportRateApiSchema,
  skipped: z.number().int(),
  userId: z.string().nullable(),
});
const ReportPeriodApiSchema = z.strictObject({
  countUntil: DaySchema,
  current: z.boolean(),
  end: DaySchema,
  kind: z.enum(ReportKind),
  start: DaySchema,
});
const ReportApiSchema = z.strictObject({
  fairShare: z.number().int().nullable(),
  hasRoutines: z.boolean(),
  highlights: z.strictObject({
    alerts: z.array(
      z.strictObject({
        count: z.number().int(),
        endedById: z.string().nullable(),
        endedOn: DaySchema.nullable(),
        endedState: z.enum(['DONE', 'SKIPPED']).nullable(),
        from: DaySchema,
        name: z.string(),
        taskId: z.string(),
        to: DaySchema,
        userId: z.string(),
      }),
    ),
    mostMissed: z.array(
      z.strictObject({
        missed: z.number().int(),
        name: z.string(),
        routineId: z.string(),
        taskId: z.string(),
      }),
    ),
    streaks: z.array(
      z.strictObject({
        capped: z.boolean(),
        length: z.number().int(),
        name: z.string(),
        routineId: z.string(),
        taskId: z.string(),
        unit: z.enum(['OCCURRENCE', 'WEEK']),
      }),
    ),
  }),
  overview: ReportCountsApiSchema.extend({
    previous: ReportCountsApiSchema,
    rateDelta: z.number().int().nullable(),
  }),
  owners: z.array(
    z.strictObject({ id: z.string(), name: z.string().nullable(), type: z.enum(OwnerType) }),
  ),
  people: z.array(ReportPersonApiSchema),
  period: ReportPeriodApiSchema.extend({
    range: z.strictObject({ first: DaySchema, last: DaySchema }),
  }),
  previous: z.strictObject({ end: DaySchema, start: DaySchema }),
  routines: z.array(
    z.strictObject({
      archived: z.boolean(),
      color: z.string(),
      done: z.number().int(),
      icon: z.string(),
      id: z.string(),
      missed: z.number().int(),
      name: z.string(),
      owner: z.strictObject({ id: z.string(), type: z.enum(OwnerType) }),
      rate: ReportRateApiSchema,
      skipped: z.number().int(),
    }),
  ),
  series: z.array(
    z.strictObject({
      done: z.number().int(),
      from: DaySchema,
      future: z.boolean(),
      missed: z.number().int(),
      to: DaySchema,
    }),
  ),
  timeZone: z.string(),
  today: DaySchema,
  unowned: z
    .strictObject({ hasTasks: z.boolean(), missed: z.number().int(), skipped: z.number().int() })
    .nullable(),
});
const PersonReportApiSchema = z.strictObject({
  counts: z.strictObject({
    all: z.number().int(),
    covered: z.number().int(),
    missed: z.number().int(),
    skipped: z.number().int(),
  }),
  items: z.array(
    z.strictObject({
      daysEarly: z.number().int().nullable(),
      doneById: z.string().nullable(),
      dueDate: DaySchema,
      ownerUserId: z.string().nullable(),
      relation: z.enum(ReportRelation),
      routineColor: z.string(),
      routineIcon: z.string(),
      routineId: z.string(),
      routineName: z.string(),
      skipReason: z.string().nullable(),
      skipReasonKey: z.enum(RoutineSkipReasonKey).nullable(),
      state: z.enum(['DONE', 'MISSED', 'SKIPPED']),
      taskId: z.string(),
      taskName: z.string(),
    }),
  ),
  // The ids used by `doneById` and `ownerUserId` (never a former member: their ids are null).
  people: z.record(
    z.string(),
    z.strictObject({
      kind: z.enum([ReportPersonKind.MEMBER, ReportPersonKind.VIEWER]),
      name: z.string().nullable(),
    }),
  ),
  period: ReportPeriodApiSchema,
  person: ReportPersonApiSchema.extend({ fairShare: z.number().int().nullable() }),
  timeZone: z.string(),
  today: DaySchema,
  truncated: z.boolean(),
});
// Spec 179: the Overdue read. Items are occurrences (never marked); `ownerUserId` is the person the item is listed under.
const OverdueItemApiSchema = z.strictObject({
  // Spec 190: the comments of the occurrence (absent when there are none).
  comments: OccurrenceCommentsApiSchema.optional(),
  dueDate: DaySchema,
  expensePlan: ExpensePlanSummaryApiSchema.nullable(),
  // Spec 191: the goal of the day and what was logged (goal tasks only).
  goal: OccurrenceGoalApiSchema.optional(),
  missedBy: z.enum(MissedBy).nullable(),
  missedOn: DaySchema.nullable(),
  override: OccurrenceOverrideApiSchema.nullable(),
  ownerUserId: z.string().nullable(),
  // Spec 189: what marking the item earns (a family task with points on).
  points: z.number().int().optional(),
  roomId: z.uuid().nullable(),
  routineId: z.uuid(),
  state: z.enum([OccurrenceStateValue.MISSED, OccurrenceStateValue.OVERDUE]),
  stockItems: z.array(StockLinkLiteApiSchema),
  stockMode: z.enum(RoutineStockMode),
  task: z.strictObject({
    assigneeIds: z.array(z.string()),
    assignmentMode: z.enum(RoutineAssignmentMode),
    frequencyKind: z.enum(RoutineFrequencyKind),
    name: z.string(),
    time: TimeApiSchema,
    weight: z.number().int(),
  }),
  taskId: z.uuid(),
  turnUserId: z.string().nullable(),
});
const OverdueApiSchema = z.strictObject({
  alerts: z.array(AlertApiSchema),
  counts: z.strictObject({
    byUser: z.record(z.string(), z.number().int()),
    mine: z.number().int(),
    missed: z.number().int(),
    total: z.number().int(),
    unassigned: z.number().int(),
  }),
  markWindowStart: DaySchema,
  missed: z.array(OverdueItemApiSchema),
  overdue: z.array(OverdueItemApiSchema),
  people: z.array(
    z.strictObject({
      kind: z.enum([RoutineWeekPersonKind.MEMBER, RoutineWeekPersonKind.VIEWER]),
      name: z.string(),
      userId: z.string(),
    }),
  ),
  rooms: z.array(RoomRefApiSchema),
  routines: z.record(z.string(), RoutineRefApiSchema),
  timeZone: z.string(),
  today: DaySchema,
});
const SkipBatchApiSchema = z.strictObject({ items: z.array(OccurrenceApiSchema) });
const BalanceTaskApiSchema = z.strictObject({
  name: z.string(),
  occurrences: z.number().int(),
  points: z.number().int(),
  routineId: z.string(),
  routineName: z.string(),
  taskId: z.string(),
  via: z.enum(['ASSIGNEE', 'ROTATION']),
  weight: z.number().int(),
});
const BalanceApiSchema = z.strictObject({
  balance: z
    .strictObject({
      balanced: z.boolean(),
      mean: z.number(),
      spread: z.number(),
      tolerance: z.number(),
    })
    .nullable(),
  familyId: z.string(),
  // The name is the display name of the member; e-mails never leave the user module.
  members: z.array(
    z.strictObject({
      done: z.number().int(),
      name: z.string(),
      planned: z.number().int(),
      taskCount: z.number().int(),
      tasks: z.array(BalanceTaskApiSchema),
      userId: z.string(),
    }),
  ),
  readOnly: z.boolean(),
  suggestions: z.array(
    z.strictObject({
      fromUserId: z.string(),
      occurrences: z.number().int(),
      points: z.number().int(),
      routineName: z.string(),
      spreadAfter: z.number(),
      spreadBefore: z.number(),
      taskId: z.string(),
      taskName: z.string(),
      toUserId: z.string(),
      weight: z.number().int(),
    }),
  ),
  unassigned: z.strictObject({
    planned: z.number().int(),
    tasks: z.array(
      z.strictObject({
        assigneeIds: z.array(z.string()),
        name: z.string(),
        occurrences: z.number().int(),
        points: z.number().int(),
        routineName: z.string(),
        taskId: z.string(),
        weight: z.number().int(),
      }),
    ),
  }),
  week: z.strictObject({
    from: DaySchema,
    phase: z.enum(['CURRENT', 'FUTURE', 'PAST']),
    to: DaySchema,
  }),
});
// Spec 185: `nextDueDate` is the open date after the write, only for a task counting from the last time done.
// Spec 186: `consumption` is what the write took out of the stock (empty when nothing was linked or the mark did not move to DONE);
// `restored` is what DONE -> SKIPPED gave back.
export const MarkItemApiSchema = z.strictObject({
  // Spec 190: the comment written together with the mark.
  comment: CommentApiSchema.optional(),
  consumption: z.array(StockConsumptionApiSchema),
  // Spec 188: the unpaid expense a DONE mark made of the open occurrence.
  expense: ExpenseCreatedApiSchema.optional(),
  item: OccurrenceApiSchema,
  nextDueDate: DaySchema.nullable().optional(),
  restored: z.array(StockRestoredApiSchema).optional(),
});

// Spec 177: requests to take or swap one occurrence, their answers and the per-date overrides they write.
const SwapPersonApiSchema = z.strictObject({ id: z.string(), name: z.string() });
const SwapOccurrenceApiSchema = z.strictObject({
  dueDate: DaySchema,
  routineId: z.string(),
  routineName: z.string(),
  taskId: z.string(),
  taskName: z.string(),
  time: TimeApiSchema,
  weight: z.number().int(),
});
const SwapRequestApiSchema = z.strictObject({
  createdAt: z.string(),
  expiresAt: z.string(),
  familyId: z.string(),
  id: z.uuid(),
  kind: z.enum(RoutineSwapKind),
  message: z.string().nullable(),
  nobodyLeft: z.boolean(),
  occurrence: SwapOccurrenceApiSchema,
  // Null when the user left.
  requester: SwapPersonApiSchema.nullable(),
  resolvedAt: z.string().nullable(),
  resolvedBy: SwapPersonApiSchema.nullable(),
  status: z.enum(RoutineSwapStatus),
  swapOccurrence: SwapOccurrenceApiSchema.nullable(),
  // Null = open to the family (PASS) or the user left.
  target: SwapPersonApiSchema.nullable(),
});
const OverrideApiSchema = z.strictObject({
  changedAt: z.string(),
  changedById: z.string().nullable(),
  dueDate: DaySchema,
  previousUserId: z.string().nullable(),
  reason: z.string().nullable(),
  source: z.enum(RoutineTurnOverrideSource),
  taskId: z.string(),
  userId: z.string(),
});
const SwapRequestsApiSchema = z.strictObject({
  incoming: z.array(SwapRequestApiSchema),
  outgoing: z.array(SwapRequestApiSchema),
});
const SwapRequestItemApiSchema = z.strictObject({ item: SwapRequestApiSchema });
const SwapAcceptApiSchema = z.strictObject({
  item: SwapRequestApiSchema,
  overrides: z.array(OverrideApiSchema),
});
const SwapOptionsApiSchema = z.strictObject({ items: z.array(SwapOccurrenceApiSchema) });
const OwnerChangeApiSchema = z.strictObject({ override: OverrideApiSchema.nullable() });
const TaskTurnsApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      canRequest: z.boolean(),
      dueDate: DaySchema,
      override: OverrideApiSchema.nullable(),
      ownerUserId: z.string().nullable(),
      request: SwapRequestApiSchema.nullable(),
    }),
  ),
  task: z.strictObject({
    familyId: z.string().nullable(),
    id: z.string(),
    name: z.string(),
    routineId: z.string(),
    routineName: z.string(),
    time: TimeApiSchema,
    weight: z.number().int(),
  }),
});
const RoutinesApiSchema = z.strictObject({
  counts: z.strictObject({ active: z.number().int(), archived: z.number().int() }),
  items: z.array(RoutineApiSchema),
  nextCursor: z.string().nullable(),
});
// Spec 185: `roomsCleared` only on an owner move (the rooms the family could not take, at its 50 room limit).
// Spec 186: `stockLinksCleared` only on an owner move (the links no item of the new owner could take over).
const RoutineItemApiSchema = z.strictObject({
  // Spec 188: only on an owner move, the expense plans it ended.
  expensePlansEnded: z.number().int().optional(),
  item: RoutineApiSchema,
  roomsCleared: z.number().int().optional(),
  stockLinksCleared: z
    .array(z.strictObject({ itemName: z.string(), taskId: z.string(), taskName: z.string() }))
    .optional(),
});

// Spec 180: the routine notices modal, the mute switch and the "today you would receive" preview.
const NoticeTypeApiSchema = z.enum([
  'ROUTINE_SWAP',
  'ROUTINE_REMINDER',
  'ROUTINE_DAY',
  'ROUTINE_ALERT',
]);
export const RoutineNoticeBodyApiSchema = z.strictObject({ muted: z.boolean() });
const RoutineNoticesApiSchema = z.strictObject({
  muted: z.boolean(),
  quiet: z.strictObject({ end: z.string(), start: z.string() }).nullable(),
  routine: z.strictObject({
    id: z.uuid(),
    name: z.string(),
    ownerName: z.string(),
    ownerType: z.enum(OwnerType),
  }),
  timeZone: z.string(),
  types: z.array(z.strictObject({ enabled: z.boolean(), type: NoticeTypeApiSchema })),
  upcoming: z.array(
    z.strictObject({
      dueDate: z.string(),
      skipped: z.enum(['QUIET_HOURS', 'SWAPPED_AWAY']).nullable(),
      takenBy: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
      taskId: z.uuid(),
      taskName: z.string(),
      time: z.string(),
      whose: z.enum(['ANY_MEMBER', 'MINE', 'PERSONAL', 'SEVERAL']),
    }),
  ),
});
const RoutineNoticesTodayApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      count: z.number().int(),
      kind: z.enum(['REMINDER', 'LATE', 'SUMMARY']),
      time: z.string(),
      title: z.string(),
      type: z.enum(['ROUTINE_REMINDER', 'ROUTINE_ALERT', 'ROUTINE_DAY']),
    }),
  ),
});
const RoutineDetailApiSchema = z.strictObject({
  archivedTasks: z.array(
    z.strictObject({
      archivedAt: z.string(),
      // Spec 182: frozen at the archive date (null for a ONCE task).
      history: z
        .strictObject({ rate30: z.number().int().nullable(), streak: z.number().int() })
        .nullable(),
      id: z.uuid(),
      name: z.string(),
    }),
  ),
  // Spec 187: `linkedExpenseCount` counts the finance rows linked to the routine (the delete confirmation).
  // Spec 190: `commentCount` counts the comments of the routine (and of each task, below): the delete confirmations.
  item: RoutineApiSchema.extend({
    commentCount: z.number().int(),
    linkedExpenseCount: z.number().int(),
    markCount: z.number().int(),
  }),
  // Spec 180: the viewer muted the routine notices (the header bell shows `bell-off-outline`).
  muted: z.boolean(),
  tasks: z.array(TaskDetailApiSchema),
});
const TaskItemApiSchema = z.strictObject({ item: TaskApiSchema });
// Spec 182: the history of one task. The people map holds names only (never e-mails); an id with no entry is a deleted account.
const HistoryMarkApiSchema = z.strictObject({
  doneById: z.string().nullable(),
  doneOn: DaySchema,
  markedAt: z.string(),
  markedById: z.string().nullable(),
  note: z.string().nullable(),
  skipReason: z.string().nullable(),
  skipReasonKey: z.enum(RoutineSkipReasonKey).nullable(),
  status: z.enum(RoutineMarkStatus),
  turnUserId: z.string().nullable(),
});
const HistoryDayApiSchema = z.strictObject({
  actions: z.array(z.enum(HistoryAction)).optional(),
  // Spec 190: the comments of the day (absent when there are none).
  comments: OccurrenceCommentsApiSchema.optional(),
  date: DaySchema,
  daysEarly: z.number().int().optional(),
  // Spec 185: only for a task counting from the last time done (null when on time).
  daysLate: z.number().int().nullable().optional(),
  // Spec 191: the goal stored on the day and what was logged (goal tasks and days with entries only).
  goal: OccurrenceGoalApiSchema.optional(),
  kind: z.enum(HistoryDayKind),
  mark: HistoryMarkApiSchema.nullable(),
  ownerUserId: z.string().nullable(),
  reason: z.enum(HistoryOffScheduleReason).optional(),
  state: z.enum(OccurrenceStateValue),
});
const HistoryStatsApiSchema = z.strictObject({
  closedInLookback: z.number().int(),
  coveredCount: z.number().int().nullable(),
  doers: z
    .array(
      z.strictObject({
        count: z.number().int(),
        former: z.boolean(),
        name: z.string(),
        userId: z.string().nullable(),
      }),
    )
    .nullable(),
  period: z.strictObject({
    cutByCountFrom: z.boolean(),
    done: z.number().int(),
    from: DaySchema,
    key: z.enum(HistoryPeriod),
    missed: z.number().int(),
    rate: z.number().int().nullable(),
    skipped: z.number().int(),
    to: DaySchema,
    unit: z.enum(['OCCURRENCE', 'WEEK']),
  }),
  record: z.strictObject({
    capped: z.boolean(),
    from: DaySchema.nullable(),
    length: z.number().int(),
    to: DaySchema.nullable(),
  }),
  streak: z.strictObject({
    brokenOn: DaySchema.nullable(),
    capped: z.boolean(),
    current: z.number().int(),
    since: DaySchema.nullable(),
  }),
});
const TaskHistoryApiSchema = z.strictObject({
  countFrom: DaySchema,
  days: z.array(HistoryDayApiSchema),
  // Spec 191: the 30 day chart of a goal task (absent for a task that never had a goal).
  goalSeries: GoalSeriesApiSchema.optional(),
  month: z.string(),
  people: z.record(
    z.string(),
    z.strictObject({ kind: z.enum(['MEMBER', 'VIEWER']), name: z.string() }),
  ),
  range: z.strictObject({ firstMonth: z.string(), lastMonth: z.string() }),
  routine: z.strictObject({
    color: z.string(),
    icon: z.string(),
    id: z.uuid(),
    name: z.string(),
    owner: z.strictObject({ id: z.string(), name: z.string(), type: z.enum(OwnerType) }),
    readOnly: z.boolean(),
  }),
  stats: HistoryStatsApiSchema.nullable(),
  task: TaskApiSchema.extend({ archivedOn: DaySchema.nullable() }),
  timeZone: z.string(),
  today: DaySchema,
});

export type AlertApiType = z.infer<typeof AlertApiSchema>;
export type BalanceApiType = z.infer<typeof BalanceApiSchema>;
export type DayApiType = z.infer<typeof DayApiSchema>;
export type ExpensePlanApiType = z.infer<typeof ExpensePlanApiSchema>;
export type ExpensePlanSummaryApiType = z.infer<typeof ExpensePlanSummaryApiSchema>;
export type HomeApiType = z.infer<typeof HomeApiSchema>;
export type MarkItemApiType = z.infer<typeof MarkItemApiSchema>;
export type OccurrenceApiType = z.infer<typeof OccurrenceApiSchema>;
export type OverdueApiType = z.infer<typeof OverdueApiSchema>;
export type OverrideApiType = z.infer<typeof OverrideApiSchema>;
export type PersonReportApiType = z.infer<typeof PersonReportApiSchema>;
export type ReportApiType = z.infer<typeof ReportApiSchema>;
export type RoutineApiType = z.infer<typeof RoutineApiSchema>;
export type RoutineDetailApiType = z.infer<typeof RoutineDetailApiSchema>;
export type RoutineItemApiType = z.infer<typeof RoutineItemApiSchema>;
export type RoutineNoticesApiType = z.infer<typeof RoutineNoticesApiSchema>;
export type RoutineNoticesTodayApiType = z.infer<typeof RoutineNoticesTodayApiSchema>;
export type RoutinesApiType = z.infer<typeof RoutinesApiSchema>;
export type SkipBatchApiType = z.infer<typeof SkipBatchApiSchema>;
export type StockConsumptionApiType = z.infer<typeof StockConsumptionApiSchema>;
export type StockLinkApiType = z.infer<typeof StockLinkApiSchema>;
export type StockLinkHomeApiType = z.infer<typeof StockLinkHomeApiSchema>;
export type StockLinkLiteApiType = z.infer<typeof StockLinkLiteApiSchema>;
export type StockRestoredApiType = z.infer<typeof StockRestoredApiSchema>;
export type SwapOccurrenceApiType = z.infer<typeof SwapOccurrenceApiSchema>;
export type SwapRequestApiType = z.infer<typeof SwapRequestApiSchema>;
export type TaskApiType = z.infer<typeof TaskApiSchema>;
export type TaskHistoryApiType = z.infer<typeof TaskHistoryApiSchema>;
export type TaskItemApiType = z.infer<typeof TaskItemApiSchema>;
export type TaskTurnsApiType = z.infer<typeof TaskTurnsApiSchema>;
export type WeekApiType = z.infer<typeof WeekApiSchema>;

export class BalanceOutput extends createZodDto(BalanceApiSchema) {}
export class DayOutput extends createZodDto(DayApiSchema) {}
export class HomeOutput extends createZodDto(HomeApiSchema) {}
export class MarkItemOutput extends createZodDto(MarkItemApiSchema) {}
export class NoticesOutput extends createZodDto(RoutineNoticesApiSchema) {}
export class NoticesTodayOutput extends createZodDto(RoutineNoticesTodayApiSchema) {}
export class OverdueOutput extends createZodDto(OverdueApiSchema) {}
export class OwnerChangeOutput extends createZodDto(OwnerChangeApiSchema) {}
export class PersonReportOutput extends createZodDto(PersonReportApiSchema) {}
export class ReportOutput extends createZodDto(ReportApiSchema) {}
export class RoutineDetailOutput extends createZodDto(RoutineDetailApiSchema) {}
export class RoutineItemOutput extends createZodDto(RoutineItemApiSchema) {}
export class RoutinesOutput extends createZodDto(RoutinesApiSchema) {}
export class SkipBatchOutput extends createZodDto(SkipBatchApiSchema) {}
export class SwapAcceptOutput extends createZodDto(SwapAcceptApiSchema) {}
export class SwapOptionsOutput extends createZodDto(SwapOptionsApiSchema) {}
export class SwapRequestItemOutput extends createZodDto(SwapRequestItemApiSchema) {}
export class SwapRequestsOutput extends createZodDto(SwapRequestsApiSchema) {}
export class TaskHistoryOutput extends createZodDto(TaskHistoryApiSchema) {}
export class TaskItemOutput extends createZodDto(TaskItemApiSchema) {}
export class TaskTurnsOutput extends createZodDto(TaskTurnsApiSchema) {}
export class WeekOutput extends createZodDto(WeekApiSchema) {}
