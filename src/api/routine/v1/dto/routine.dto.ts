import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  OccurrenceStateValue,
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineDayPeriod,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineRotationUnit,
  RoutineSkipReasonKey,
  RoutineTimeKind,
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

// Spec 176: `GET /routines/balance`.
export const BalanceQueryApiSchema = z.object({
  familyId: z.uuid(),
  week: DaySchema.optional(),
});

const FrequencyApiSchema = z.union([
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
const TimeApiSchema = z.union([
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
const RoutineApiSchema = z.strictObject({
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
const TaskApiSchema = z.strictObject({
  archivedAt: z.string().nullable(),
  assigneeIds: z.array(z.string()),
  assignmentMode: z.enum(RoutineAssignmentMode),
  endDate: DaySchema.nullable(),
  frequency: FrequencyApiSchema,
  id: z.uuid(),
  name: z.string(),
  notes: z.string().nullable(),
  rotation: RotationViewApiSchema.nullable(),
  routineId: z.uuid(),
  startDate: DaySchema,
  time: TimeApiSchema,
  // Spec 176: effort 1-5 (default 2).
  weight: z.number().int(),
});
// Spec 174: tasks of the detail carry the marks a delete would take with them.
const TaskDetailApiSchema = TaskApiSchema.extend({ markCount: z.number().int() });
const MarkApiSchema = z.strictObject({
  doneById: z.string().nullable(),
  doneOn: DaySchema,
  id: z.uuid(),
  markedAt: z.string(),
  markedById: z.string().nullable(),
  skipReason: z.string().nullable(),
  skipReasonKey: z.enum(RoutineSkipReasonKey).nullable(),
  status: z.enum(RoutineMarkStatus),
  turnUserId: z.string().nullable(),
  // Spec 176: the task weight stored with the mark (null: personal or older mark).
  weight: z.number().int().nullable(),
});
const OccurrenceApiSchema = z.strictObject({
  dueDate: DaySchema,
  mark: MarkApiSchema.nullable(),
  routineId: z.uuid(),
  state: z.enum(OccurrenceStateValue),
  task: z.strictObject({
    assigneeIds: z.array(z.string()),
    // Spec 175 (additive): the mode, the rotation unit and the next due day of a rotation by occurrence.
    assignmentMode: z.enum(RoutineAssignmentMode),
    frequencyKind: z.enum(RoutineFrequencyKind),
    name: z.string(),
    rotationNext: z.strictObject({ date: DaySchema, userId: z.string() }).nullable(),
    rotationUnit: z.enum(RoutineRotationUnit).nullable(),
    time: TimeApiSchema,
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
const DayApiSchema = z.strictObject({
  date: DaySchema,
  items: z.array(OccurrenceApiSchema),
  previous: z.array(OccurrenceApiSchema),
  routines: z.record(z.string(), RoutineRefApiSchema),
  summary: z.strictObject({
    done: z.number().int(),
    due: z.number().int(),
    skipped: z.number().int(),
  }),
  // Additive to the spec contract: the user's time zone, so the client can recompute OVERDUE every minute.
  timeZone: z.string(),
  today: DaySchema,
  upcoming: z.array(OccurrenceApiSchema),
  weekGoals: z.array(OccurrenceApiSchema),
});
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
const MarkItemApiSchema = z.strictObject({ item: OccurrenceApiSchema });
const RoutinesApiSchema = z.strictObject({
  counts: z.strictObject({ active: z.number().int(), archived: z.number().int() }),
  items: z.array(RoutineApiSchema),
  nextCursor: z.string().nullable(),
});
const RoutineItemApiSchema = z.strictObject({ item: RoutineApiSchema });
const RoutineDetailApiSchema = z.strictObject({
  archivedTasks: z.array(
    z.strictObject({ archivedAt: z.string(), id: z.uuid(), name: z.string() }),
  ),
  item: RoutineApiSchema.extend({ markCount: z.number().int() }),
  tasks: z.array(TaskDetailApiSchema),
});
const TaskItemApiSchema = z.strictObject({ item: TaskApiSchema });

export type BalanceApiType = z.infer<typeof BalanceApiSchema>;
export type DayApiType = z.infer<typeof DayApiSchema>;
export type MarkItemApiType = z.infer<typeof MarkItemApiSchema>;
export type OccurrenceApiType = z.infer<typeof OccurrenceApiSchema>;
export type RoutineApiType = z.infer<typeof RoutineApiSchema>;
export type RoutineDetailApiType = z.infer<typeof RoutineDetailApiSchema>;
export type RoutineItemApiType = z.infer<typeof RoutineItemApiSchema>;
export type RoutinesApiType = z.infer<typeof RoutinesApiSchema>;
export type TaskApiType = z.infer<typeof TaskApiSchema>;
export type TaskItemApiType = z.infer<typeof TaskItemApiSchema>;

export class BalanceOutput extends createZodDto(BalanceApiSchema) {}
export class DayOutput extends createZodDto(DayApiSchema) {}
export class MarkItemOutput extends createZodDto(MarkItemApiSchema) {}
export class RoutineDetailOutput extends createZodDto(RoutineDetailApiSchema) {}
export class RoutineItemOutput extends createZodDto(RoutineItemApiSchema) {}
export class RoutinesOutput extends createZodDto(RoutinesApiSchema) {}
export class TaskItemOutput extends createZodDto(TaskItemApiSchema) {}
