import { CommentApiType } from '@api/routine/v1/dto/routine-comment.dto';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';

// Spec 190: a comment of the API. `author` is absent for a former member; names come from the users read of the request.
export function toCommentOutput(
  comment: RoutineOccurrenceCommentEntity,
  names: ReadonlyMap<string, string>,
  flags: { canEdit: boolean; unread?: boolean },
): CommentApiType {
  const authorName = comment.authorId === null ? undefined : names.get(comment.authorId);

  return {
    ...(comment.authorId !== null && authorName !== undefined
      ? { author: { id: comment.authorId, name: authorName } }
      : {}),
    body: comment.body,
    canEdit: flags.canEdit,
    createdAt: comment.createdAt.toISOString(),
    ...(comment.editedAt ? { editedAt: comment.editedAt.toISOString() } : {}),
    id: comment.id,
    ...(comment.mentions.length > 0 ? { mentions: comment.mentions } : {}),
    ...(flags.unread === undefined ? {} : { unread: flags.unread }),
  };
}
