// Spec 190: a comment on one occurrence (task + due date). `authorId` null = a former member (account deleted). `body` keeps the
// `@{userId}` tokens; `mentions` are the user ids of those tokens (the author is never one of them).
export interface RoutineOccurrenceCommentEntity {
  authorId: null | string;
  body: string;
  createdAt: Date;
  dueDate: string;
  editedAt: Date | null;
  id: string;
  mentions: string[];
  taskId: string;
}
// What the counts of the reads show for one occurrence (key `${taskId}|${dueDate}`).
export interface OccurrenceCommentCount {
  count: number;
  unread: boolean;
}
export interface RoutineCommentTotals {
  routine: number;
  tasks: Map<string, number>;
}
