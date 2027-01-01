import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';
import { RecurrenceUnit } from '@finance/domain/enum';
import { normalizeNotes, NOTES_MAX } from '@finance/domain/service/Notes';

// The facts of the task the series position is computed from (`ManagedSeriesPosition`, spec 188 FR 11).
const ScheduleSchema = z.object({
  mode: z.enum(['CALENDAR', 'FROM_LAST_DONE']),
  // The task's open date (null when it has none, e.g. past its end date).
  openDate: CalendarDateSchema.nullable(),
  taskEndDate: CalendarDateSchema.nullable(),
  // The first due date of the task (the anchor of a calendar task).
  taskStartDate: CalendarDateSchema,
});
const RuleSchema = z.object({
  interval: z.number().int().min(1),
  unit: z.enum(RecurrenceUnit),
});
const TemplateSchema = z
  .object({
    accountId: z.string().min(1).optional(),
    categoryId: z.string().min(1),
    creditCardId: z.string().min(1).optional(),
    description: z.string().trim().min(1).max(120),
    notes: z
      .string()
      .trim()
      .max(NOTES_MAX)
      .nullable()
      .optional()
      .transform((value) => normalizeNotes(value ?? null)),
    tagIds: z.array(z.string().min(1)).max(10).optional(),
    value: ValueSchema,
  })
  .refine(
    (template) => (template.accountId === undefined) !== (template.creditCardId === undefined),
    {
      message: 'Send either accountId or creditCardId',
    },
  );

export const ConfirmManagedOccurrenceSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  doneOn: CalendarDateSchema,
  taskId: z.string().min(1),
  today: CalendarDateSchema,
});
export const DeleteManagedOccurrenceRowSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  rowId: z.string().min(1),
  today: CalendarDateSchema,
});
export const EndManagedRecurrencesSchema = z.object({
  reason: z.enum([
    'OWNER_MOVED',
    'PLAN_REMOVED',
    'ROUTINE_ARCHIVED',
    'SOURCE_ARCHIVED',
    'TASK_ARCHIVED',
  ]),
  release: z.boolean().optional(),
  routineIds: z.array(z.string().min(1)).optional(),
  taskIds: z.array(z.string().min(1)).optional(),
});
export const FindManagedRecurrencesByTasksSchema = z.object({
  taskIds: z.array(z.string().min(1)),
});
export const SaveManagedRecurrenceSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
  routineId: z.string().min(1),
  rule: RuleSchema,
  schedule: ScheduleSchema,
  taskId: z.string().min(1),
  template: TemplateSchema,
});
export const SyncManagedRecurrenceSchema = z.object({
  rule: RuleSchema,
  schedule: ScheduleSchema,
  taskId: z.string().min(1),
});

export type ConfirmManagedOccurrenceInput = z.input<typeof ConfirmManagedOccurrenceSchema>;
export type DeleteManagedOccurrenceRowInput = z.input<typeof DeleteManagedOccurrenceRowSchema>;
export type EndManagedRecurrencesInput = z.input<typeof EndManagedRecurrencesSchema>;
export type FindManagedRecurrencesByTasksInput = z.input<
  typeof FindManagedRecurrencesByTasksSchema
>;
export type SaveManagedRecurrenceInput = z.input<typeof SaveManagedRecurrenceSchema>;
export type SyncManagedRecurrenceInput = z.input<typeof SyncManagedRecurrenceSchema>;
