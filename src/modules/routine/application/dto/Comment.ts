import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const IdSchema = z.string().min(1);
const AccessibleOwnersSchema = z.array(
  z.object({
    archived: z.boolean().optional(),
    owner: z.enum(OwnerType),
    ownerId: IdSchema,
  }),
);
const DaySchema = z.iso.date();
const Caller = { accessibleOwners: AccessibleOwnersSchema, userId: IdSchema };
// The length and the lines of the text are business rules (422 COMMENT_INVALID), so the body is not capped here.
const BodySchema = z.string();
// Resolved by the API from the family (one read): the accepted members and the current names of the `@{id}` tokens.
const WriteContext = {
  acceptedMemberIds: z.array(IdSchema),
  names: z.record(z.string(), z.string().nullable()),
  today: DaySchema,
};

export const CreateCommentBodySchema = z.strictObject({ body: BodySchema });
export const UpdateCommentBodySchema = z.strictObject({ body: BodySchema });
export const MarkReadBodySchema = z.strictObject({ lastReadAt: z.iso.datetime() });
// Spec 190 FR 10: the comment written together with a mark.
export const MarkCommentSchema = z.strictObject({ body: BodySchema });

export const GetCommentsSchema = z.strictObject({
  ...Caller,
  dueDate: DaySchema,
  taskId: IdSchema,
  today: DaySchema,
});
export type GetCommentsInput = z.input<typeof GetCommentsSchema>;

export const CreateCommentSchema = z.strictObject({
  ...Caller,
  ...WriteContext,
  body: BodySchema,
  dueDate: DaySchema,
  taskId: IdSchema,
});
export type CreateCommentInput = z.input<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.strictObject({
  ...Caller,
  ...WriteContext,
  body: BodySchema,
  commentId: IdSchema,
});
export type UpdateCommentInput = z.input<typeof UpdateCommentSchema>;

export const DeleteCommentSchema = z.strictObject({ ...Caller, commentId: IdSchema });
export type DeleteCommentInput = z.input<typeof DeleteCommentSchema>;

export const MarkCommentsReadSchema = z.strictObject({
  ...Caller,
  dueDate: DaySchema,
  lastReadAt: z.date(),
  taskId: IdSchema,
});
export type MarkCommentsReadInput = z.input<typeof MarkCommentsReadSchema>;

export const CommentCountsSchema = z.strictObject({
  pairs: z.array(z.strictObject({ dueDate: DaySchema, taskId: IdSchema })),
  // Tasks of personal routines: nobody else reads them, so they are never unread (FR 14).
  personalTaskIds: z.array(IdSchema),
  viewerId: IdSchema,
});
export type CommentCountsInput = z.input<typeof CommentCountsSchema>;

export const CountRoutineCommentsSchema = z.strictObject({ routineIds: z.array(IdSchema) });
export type CountRoutineCommentsInput = z.input<typeof CountRoutineCommentsSchema>;

export const DeleteMemberCommentReadsSchema = z.strictObject({
  familyId: IdSchema,
  userId: IdSchema,
});
export type DeleteMemberCommentReadsInput = z.input<typeof DeleteMemberCommentReadsSchema>;
