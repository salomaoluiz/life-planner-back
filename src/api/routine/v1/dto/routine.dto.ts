import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  RecurrenceUnit,
  RoutineDayPeriod,
  RoutineFrequencyKind,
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
  endDate: DaySchema.nullable(),
  frequency: FrequencyApiSchema,
  id: z.uuid(),
  name: z.string(),
  notes: z.string().nullable(),
  routineId: z.uuid(),
  startDate: DaySchema,
  time: TimeApiSchema,
});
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
  item: RoutineApiSchema,
  tasks: z.array(TaskApiSchema),
});
const TaskItemApiSchema = z.strictObject({ item: TaskApiSchema });

export type RoutineApiType = z.infer<typeof RoutineApiSchema>;
export type RoutineDetailApiType = z.infer<typeof RoutineDetailApiSchema>;
export type RoutineItemApiType = z.infer<typeof RoutineItemApiSchema>;
export type RoutinesApiType = z.infer<typeof RoutinesApiSchema>;
export type TaskApiType = z.infer<typeof TaskApiSchema>;
export type TaskItemApiType = z.infer<typeof TaskItemApiSchema>;

export class RoutineDetailOutput extends createZodDto(RoutineDetailApiSchema) {}
export class RoutineItemOutput extends createZodDto(RoutineItemApiSchema) {}
export class RoutinesOutput extends createZodDto(RoutinesApiSchema) {}
export class TaskItemOutput extends createZodDto(TaskItemApiSchema) {}
