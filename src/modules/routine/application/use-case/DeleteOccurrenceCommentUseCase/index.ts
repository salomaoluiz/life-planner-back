import { Inject, NotFoundException } from '@nestjs/common';

import { DeleteCommentInput, DeleteCommentSchema } from '@routine/application/dto/Comment';
import { CommentContext, loadCommentContext } from '@routine/application/service/CommentContext';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  IRoutineCommentRepository,
  IRoutineMarkRepository,
  IRoutineSwapRepository,
} from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export type DeletedComment = {
  commentId: string;
  dueDate: string;
  // The comment as it was: the activity entry keeps its snapshot.
  item: RoutineOccurrenceCommentEntity;
  taskId: string;
} & CommentContext;

// Spec 190 FR 8: only the author deletes; the row is removed (no placeholder).
export class DeleteOccurrenceCommentUseCase implements UseCaseWithParams<
  DeleteCommentInput,
  DeletedComment
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: DeleteCommentInput): Promise<DeletedComment> {
    const input = validate(DeleteCommentSchema, params);

    return withRoutineErrors(async () => {
      const current = await this.comments.findById(input.commentId);

      if (!current) {
        throw new NotFoundException({
          code: RoutineErrorCode.COMMENT_NOT_FOUND,
          message: 'Comment not found',
          statusCode: 404,
        });
      }

      const context = await loadCommentContext(
        { marks: this.marks, swaps: this.swaps },
        input.accessibleOwners,
        { dueDate: current.dueDate, taskId: current.taskId },
      );

      if (current.authorId !== input.userId) {
        throw new RoutineError(
          RoutineErrorCode.NOT_COMMENT_AUTHOR,
          'Only the author deletes a comment',
        );
      }

      assertRoutineWritable(context.routine, input.accessibleOwners);

      if (context.task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The task is archived');
      }

      await this.comments.delete(input.commentId);

      return {
        ...context,
        commentId: current.id,
        dueDate: current.dueDate,
        item: current,
        taskId: current.taskId,
      };
    });
  }
}
