import { CommentRow } from '@routine/data/repository/datasource/IRoutineCommentDatasource';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';

export function toCommentEntity(row: CommentRow): RoutineOccurrenceCommentEntity {
  return {
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
    dueDate: row.due_date.toISOString().slice(0, 10),
    editedAt: row.edited_at,
    id: row.id,
    mentions: row.mentions.map((mention) => mention.user_id),
    taskId: row.task_id,
  };
}
