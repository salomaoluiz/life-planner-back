import { Inject } from '@nestjs/common';

import { GetCommentsInput, GetCommentsSchema } from '@routine/application/dto/Comment';
import { CommentContext, loadCommentContext } from '@routine/application/service/CommentContext';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { isTaskArchived } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import {
  IRoutineCommentRepository,
  IRoutineMarkRepository,
  IRoutineSwapRepository,
} from '@routine/domain/repository';
import { CommentOccurrence } from '@routine/domain/service/CommentOccurrence';
import { CommentRules } from '@routine/domain/service/CommentRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface OccurrenceThread extends CommentContext {
  commentable: boolean;
  items: ThreadComment[];
  lastReadAt: Date | null;
  readOnly: boolean;
}
export type ThreadComment = {
  canEdit: boolean;
  unread: boolean;
} & RoutineOccurrenceCommentEntity;

// Spec 190 FR 5-7, 12-15: the conversation of one occurrence. `OCCURRENCE_NOT_FOUND` only when the date is not commentable AND
// has no comments. Own comments are never unread and an edit never makes a comment unread again (`created_at` decides).
export class GetOccurrenceCommentsUseCase implements UseCaseWithParams<
  GetCommentsInput,
  OccurrenceThread
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: GetCommentsInput): Promise<OccurrenceThread> {
    const input = validate(GetCommentsSchema, params);

    return withRoutineErrors(async () => {
      const context = await loadCommentContext(
        { marks: this.marks, swaps: this.swaps },
        input.accessibleOwners,
        input,
      );
      const [items, lastReadAt] = await Promise.all([
        this.comments.list(input.taskId, input.dueDate),
        this.comments.findReadAt(input.taskId, input.dueDate, input.userId),
      ]);
      const commentable = CommentOccurrence.isCommentable({
        dueDate: input.dueDate,
        floatingOpenDate: context.floatingOpenDate,
        hasComments: items.length > 0,
        hasMark: context.mark !== null,
        task: context.task,
        today: input.today,
      });

      if (!commentable) {
        throw new RoutineError(
          RoutineErrorCode.OCCURRENCE_NOT_FOUND,
          'The date has no occurrence to comment on',
        );
      }

      const readOnly =
        isTaskArchived(context.task, context.routine) ||
        isOwnerArchived(input.accessibleOwners, context.routine);
      const personal = context.routine.owner === OwnerType.USER;

      return {
        ...context,
        commentable,
        items: items.map((item) => ({
          ...item,
          canEdit: CommentRules.canEdit({
            authorId: item.authorId,
            readOnly,
            viewerId: input.userId,
          }),
          unread:
            !personal &&
            item.authorId !== input.userId &&
            (lastReadAt === null || item.createdAt.getTime() > lastReadAt.getTime()),
        })),
        lastReadAt,
        readOnly,
      };
    });
  }
}
