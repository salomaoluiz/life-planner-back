import { z } from 'zod';

import {
  ROUTINE_STOCK_LINK_LIMIT,
  RoutineSkipReasonKey,
  SKIP_BATCH_MAX,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);
// The user's clock is resolved by the API layer from their time zone; the client never sends "now".
const ClockSchema = z.object({
  minutes: z.number().int().min(0).max(1439),
  today: z.iso.date(),
});
const MemberLoaderSchema = z.custom<(familyId: string) => Promise<string[]>>(
  (value) => typeof value === 'function',
);

// A real calendar date (`2026-02-30` is refused with a 400).
export const DueDateParamSchema = z.iso.date();
// The length of the reason is a business rule (422 SKIP_REASON_TOO_LONG), so it is not capped here.
const SkipShape = {
  skipReason: z.string().optional(),
  skipReasonKey: z.enum(RoutineSkipReasonKey).optional(),
};
const WriteContext = {
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  dueDate: DueDateParamSchema,
  loadMemberIds: MemberLoaderSchema,
  taskId: IdSchema,
  userId: IdSchema,
};

// Spec 179: skip several due dates of one task at once (1 to 14, distinct).
export const SkipBatchSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  dueDates: z
    .array(DueDateParamSchema)
    .min(1)
    .max(SKIP_BATCH_MAX)
    .refine((dates) => new Set(dates).size === dates.length, 'dueDates must be distinct'),
  taskId: IdSchema,
  userId: IdSchema,
  ...SkipShape,
});
export type SkipBatchInput = z.input<typeof SkipBatchSchema>;
export const DeleteMarkSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  dueDate: DueDateParamSchema,
  // Spec 191: set only by the goal use cases (never by a request body): the auto DONE of a goal day is undone through them.
  source: z.literal('GOAL').optional(),
  taskId: IdSchema,
});
export type DeleteMarkInput = z.input<typeof DeleteMarkSchema>;
export const DayQuerySchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  date: DueDateParamSchema.optional(),
  // Spec 177: the family member ids, loaded only when the viewer has an open request to the family (for "nobody accepted yet").
  loadMemberIds: MemberLoaderSchema.optional(),
  now: z.date().optional(),
  ownerId: IdSchema.optional(),
  // Spec 177: the viewer; without it the day carries no request data.
  userId: IdSchema.optional(),
});
export type DayQueryInput = z.input<typeof DayQuerySchema>;
// Spec 185: the note and `doneOn` are business rules (422 NOTE_TOO_LONG, NOTE_NOT_ALLOWED, DONE_ON_INVALID), so only their
// types are checked here. A SKIPPED body takes `note` only to answer NOTE_NOT_ALLOWED.
const NoteShape = { note: z.string().nullable().optional() };
// Spec 186: what the user chose for the linked items of a DONE mark (the items, quantities and skips are business rules: 422).
const ConsumptionSchema = z
  .array(
    z.strictObject({
      itemId: IdSchema,
      quantity: z.union([z.string(), z.number()]).optional(),
      skip: z.boolean().optional(),
    }),
  )
  .max(ROUTINE_STOCK_LINK_LIMIT * 2);
// Spec 190 FR 10: an optional comment written with the mark, in the same transaction. The API resolves the accepted members and the
// names of the `@{id}` tokens; the text rules are business rules (422 COMMENT_INVALID), so the body is not capped here.
const CommentShape = {
  comment: z.strictObject({ body: z.string() }).optional(),
  loadNames: z
    .custom<
      (ids: string[]) => Promise<Record<string, null | string>>
    >((value) => typeof value === 'function')
    .optional(),
};
// `status` decides which fields exist: extra fields are refused.
export const SetMarkSchema = z.discriminatedUnion('status', [
  z.strictObject({
    ...WriteContext,
    ...NoteShape,
    ...CommentShape,
    consumption: ConsumptionSchema.optional(),
    doneById: IdSchema.optional(),
    doneOn: DueDateParamSchema.optional(),
    // Spec 191: set only by the goal use cases (never by a request body): a DONE on a goal task comes from its entries.
    source: z.literal('GOAL').optional(),
    status: z.literal('DONE'),
  }),
  z.strictObject({
    ...WriteContext,
    ...NoteShape,
    ...CommentShape,
    ...SkipShape,
    status: z.literal('SKIPPED'),
  }),
]);
export type SetMarkInput = z.input<typeof SetMarkSchema>;
export const CountMarksSchema = z.strictObject({ routineId: IdSchema });
export type CountMarksInput = z.input<typeof CountMarksSchema>;

// Spec 188: the open date of a task with an expense plan, read under the task lock (the write context of the API layer).
export const TaskExpenseContextSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  clock: ClockSchema,
  taskId: IdSchema,
});
export type TaskExpenseContextInput = z.input<typeof TaskExpenseContextSchema>;
export const SetMarkExpenseRowSchema = z.strictObject({
  accessibleOwners: AccessibleOwnersSchema,
  dueDate: DueDateParamSchema,
  expenseRowId: IdSchema.nullable(),
  taskId: IdSchema,
});
export type SetMarkExpenseRowInput = z.input<typeof SetMarkExpenseRowSchema>;
