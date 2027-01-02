import { Prisma } from '@db/client';
import { CommentWrite } from '@routine/domain/repository';

export type CommentRow = Prisma.RoutineOccurrenceCommentGetPayload<{
  include: { mentions: true };
}>;
export const COMMENT_INCLUDE = { mentions: true } satisfies Prisma.RoutineOccurrenceCommentInclude;
export interface CommentCountRow {
  count: number;
  due_date: string;
  task_id: string;
  unread: boolean;
}
export interface CommentTotalsRow {
  count: number;
  routine_id: string;
  task_id: string;
}
export interface IRoutineCommentDatasource {
  countByOccurrences(
    pairs: { dueDate: string; taskId: string }[],
    viewerId: string,
  ): Promise<CommentCountRow[]>;
  countByRoutines(routineIds: string[]): Promise<CommentTotalsRow[]>;
  countForOccurrence(taskId: string, dueDate: string): Promise<number>;
  // Null when the limit was reached (checked under the task lock).
  create(input: CommentWrite, limit: number): Promise<CommentRow | null>;
  delete(id: string): Promise<void>;
  deleteReadsByMember(familyId: string, userId: string): Promise<void>;
  findById(id: string): Promise<CommentRow | null>;
  findReadAt(taskId: string, dueDate: string, userId: string): Promise<Date | null>;
  list(taskId: string, dueDate: string): Promise<CommentRow[]>;
  markRead(taskId: string, dueDate: string, userId: string, lastReadAt: Date): Promise<void>;
  update(
    id: string,
    input: { body: string; editedAt: Date; mentions: string[] },
  ): Promise<CommentRow>;
}
