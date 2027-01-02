import { Prisma } from '@db/client';
import { CommentRow } from '@routine/data/repository/datasource/IRoutineCommentDatasource';
import { CommentWrite } from '@routine/domain/repository';

function toDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

// Spec 190: inserts a comment with its mentions in the open transaction. The caller holds the task row lock, so the count and
// the insert are never interleaved; null when the occurrence already has `limit` comments.
export async function insertComment(
  tx: Prisma.TransactionClient,
  input: CommentWrite,
  limit: number,
): Promise<CommentRow | null> {
  const count = await tx.routineOccurrenceComment.count({
    where: { due_date: toDay(input.dueDate), task_id: input.taskId },
  });

  if (count >= limit) {
    return null;
  }

  return tx.routineOccurrenceComment.create({
    data: {
      author_id: input.authorId,
      body: input.body,
      due_date: toDay(input.dueDate),
      mentions: { create: input.mentions.map((user_id) => ({ user_id })) },
      task_id: input.taskId,
    },
    include: { mentions: true },
  });
}
