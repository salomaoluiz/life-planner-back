import { Inject, NotFoundException } from '@nestjs/common';

import { UpdateCommentInput, UpdateCommentSchema } from '@routine/application/dto/Comment';
import {
  CommentContext,
  loadCommentContext,
  loadCommentPeople,
} from '@routine/application/service/CommentContext';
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
import { CommentRules } from '@routine/domain/service/CommentRules';
import { CommentText } from '@routine/domain/service/CommentText';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export type UpdatedComment = {
  acceptedMemberIds: string[];
  // The user ids mentioned by the edit that the comment did not mention before (they get the push).
  addedMentions: string[];
  item: RoutineOccurrenceCommentEntity;
  names: Record<string, null | string>;
} & CommentContext;

// Spec 190 FR 8: only the author edits, any time, with the same validation; `edited_at` is set and the mentions recomputed.
export class UpdateOccurrenceCommentUseCase implements UseCaseWithParams<
  UpdateCommentInput,
  UpdatedComment
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: UpdateCommentInput): Promise<UpdatedComment> {
    const input = validate(UpdateCommentSchema, params);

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
          'Only the author edits a comment',
        );
      }

      assertRoutineWritable(context.routine, input.accessibleOwners);

      if (context.task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The task is archived');
      }

      const people = await loadCommentPeople(
        input,
        context.routine,
        CommentText.parse(input.body).mentions,
      );
      const text = CommentText.validate(input.body, people.names);

      if (!text.ok) {
        throw routineRefusal(RoutineErrorCode.COMMENT_INVALID, 'The comment text is not valid', {
          reason: text.reason,
        });
      }

      const mentions = CommentRules.assertMentions({
        acceptedMemberIds: new Set(people.acceptedMemberIds),
        authorId: input.userId,
        mentions: CommentText.parse(text.text).mentions,
        ownerType: context.routine.owner,
      });
      const item = await this.comments.update(input.commentId, {
        body: text.text,
        editedAt: new Date(),
        mentions,
      });

      return {
        ...context,
        ...people,
        addedMentions: mentions.filter((id) => !current.mentions.includes(id)),
        item,
      };
    });
  }
}
