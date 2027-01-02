import { Inject } from '@nestjs/common';

import { CreateCommentInput, CreateCommentSchema } from '@routine/application/dto/Comment';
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
import {
  IRoutineCommentRepository,
  IRoutineMarkRepository,
  IRoutineSwapRepository,
} from '@routine/domain/repository';
import { CommentOccurrence } from '@routine/domain/service/CommentOccurrence';
import { CommentRules } from '@routine/domain/service/CommentRules';
import { CommentText } from '@routine/domain/service/CommentText';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export type CreatedComment = {
  // The accepted members of the family (empty for a personal routine): the push recipients come from them.
  acceptedMemberIds: string[];
  item: RoutineOccurrenceCommentEntity;
  names: Record<string, null | string>;
} & CommentContext;

// Spec 190 FR 5-9: order is access -> writable/archived -> text -> mentions -> commentable date -> limit (under the task lock) ->
// create. Runs inside the ambient transaction of the API service, so the push notices are written with it.
export class CreateOccurrenceCommentUseCase implements UseCaseWithParams<
  CreateCommentInput,
  CreatedComment
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: CreateCommentInput): Promise<CreatedComment> {
    const input = validate(CreateCommentSchema, params);

    return withRoutineErrors(async () => {
      const context = await loadCommentContext(
        { marks: this.marks, swaps: this.swaps },
        input.accessibleOwners,
        input,
      );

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
      const count = await this.comments.countForOccurrence(input.taskId, input.dueDate);

      if (
        !CommentOccurrence.isCommentable({
          dueDate: input.dueDate,
          floatingOpenDate: context.floatingOpenDate,
          hasComments: count > 0,
          hasMark: context.mark !== null,
          task: context.task,
          today: input.today,
        })
      ) {
        throw routineRefusal(
          RoutineErrorCode.OCCURRENCE_NOT_FOUND,
          'The date has no occurrence to comment on',
        );
      }

      CommentRules.assertLimit(count);

      const item = await this.comments.create({
        authorId: input.userId,
        body: text.text,
        dueDate: input.dueDate,
        mentions,
        taskId: input.taskId,
      });

      return { ...context, ...people, item };
    });
  }
}
