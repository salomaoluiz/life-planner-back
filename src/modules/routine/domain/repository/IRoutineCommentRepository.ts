import {
  OccurrenceCommentCount,
  RoutineCommentTotals,
  RoutineOccurrenceCommentEntity,
} from '@routine/domain/entity/RoutineOccurrenceCommentEntity';

// Spec 190: the comments of an occurrence (task + due date). Writes join the ambient transaction of the API service.
export interface CommentWrite {
  authorId: string;
  body: string;
  dueDate: string;
  mentions: string[];
  taskId: string;
}
export interface IRoutineCommentRepository {
  // Spec 190: ONE grouped statement for every pair, the viewer's read row in the same join; key `${taskId}|${dueDate}`.
  countByOccurrences(
    pairs: { dueDate: string; taskId: string }[],
    viewerId: string,
  ): Promise<Map<string, OccurrenceCommentCount>>;
  // ONE grouped statement: the comments of every task of the routines (routine key = routine id, tasks by task id).
  countByRoutines(routineIds: string[]): Promise<Map<string, RoutineCommentTotals>>;
  countForOccurrence(taskId: string, dueDate: string): Promise<number>;
  // Locks the task row, checks the limit (`COMMENT_LIMIT`) and inserts the comment with its mentions.
  create(input: CommentWrite): Promise<RoutineOccurrenceCommentEntity>;
  delete(id: string): Promise<void>;
  // The read rows of a member of the family (they left): in the removal transaction.
  deleteReadsByMember(familyId: string, userId: string): Promise<void>;
  findById(id: string): Promise<null | RoutineOccurrenceCommentEntity>;
  findReadAt(taskId: string, dueDate: string, userId: string): Promise<Date | null>;
  // `created_at`, then `id`, mentions loaded in the same read.
  list(taskId: string, dueDate: string): Promise<RoutineOccurrenceCommentEntity[]>;
  // Upsert that only moves forward (`GREATEST`); the caller clamps to the newest comment.
  markRead(taskId: string, dueDate: string, userId: string, lastReadAt: Date): Promise<void>;
  update(
    id: string,
    input: { body: string; editedAt: Date; mentions: string[] },
  ): Promise<RoutineOccurrenceCommentEntity>;
}
