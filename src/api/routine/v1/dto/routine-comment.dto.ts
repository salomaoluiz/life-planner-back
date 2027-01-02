import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { OccurrenceStateValue } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const DaySchema = z.iso.date();

// Spec 190: the text rules (length, lines) are business rules (422 COMMENT_INVALID), so the body is not capped here.
export const CommentOccurrenceParamApiSchema = z.strictObject({
  dueDate: DaySchema,
  taskId: z.uuid(),
});
export const CommentIdParamApiSchema = z.strictObject({ commentId: z.uuid() });
export const CommentBodyApiSchema = z.strictObject({ body: z.string() });
export const CommentReadBodyApiSchema = z.strictObject({ lastReadAt: z.iso.datetime() });

const CommentPersonApiSchema = z.strictObject({ id: z.string(), name: z.string() });
export const CommentApiSchema = z.strictObject({
  // Absent = a former member ("Ex-membro").
  author: CommentPersonApiSchema.optional(),
  body: z.string(),
  canEdit: z.boolean(),
  createdAt: z.string(),
  editedAt: z.string().optional(),
  id: z.uuid(),
  mentions: z.array(z.string()).optional(),
  // Thread reads only: true for a comment of someone else newer than the viewer's last read.
  unread: z.boolean().optional(),
});
const CommentItemApiSchema = z.strictObject({ item: CommentApiSchema });
const CommentThreadApiSchema = z.strictObject({
  items: z.array(CommentApiSchema),
  members: z.array(CommentPersonApiSchema).optional(),
  // The `@{id}` tokens whose user is not a current member: the name, or null for a former member.
  names: z.record(z.string(), z.string().nullable()).optional(),
  occurrence: z.strictObject({
    doneBy: CommentPersonApiSchema.optional(),
    dueDate: DaySchema,
    markedAt: z.string().optional(),
    markNote: z
      .strictObject({ at: z.string(), by: CommentPersonApiSchema.optional(), text: z.string() })
      .optional(),
    ownerType: z.enum(OwnerType),
    ownerUserId: z.string().optional(),
    readOnly: z.boolean(),
    routineName: z.string(),
    state: z.enum(OccurrenceStateValue),
    taskId: z.uuid(),
    taskName: z.string(),
    time: z.string().optional(),
  }),
});
// The counts an occurrence of a read carries (absent when there are no comments).
export const OccurrenceCommentsApiSchema = z.strictObject({
  count: z.number().int(),
  unread: z.boolean(),
});

export type CommentApiType = z.infer<typeof CommentApiSchema>;
export type CommentThreadApiType = z.infer<typeof CommentThreadApiSchema>;

export class CommentItemOutput extends createZodDto(CommentItemApiSchema) {}
export class CommentThreadOutput extends createZodDto(CommentThreadApiSchema) {}
