import { Inject } from '@nestjs/common';

import { MarkCommentsReadInput, MarkCommentsReadSchema } from '@routine/application/dto/Comment';
import { loadCommentTask } from '@routine/application/service/CommentContext';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { IRoutineCommentRepository, IRoutineMarkRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 190 FR 12: the read instant is clamped to the newest comment and only moves forward (the database keeps the greater
// value), so it is idempotent. Reading is allowed on an archived routine.
export class MarkOccurrenceCommentsReadUseCase implements UseCaseWithParams<
  MarkCommentsReadInput,
  void
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
  ) {}

  async execute(params: MarkCommentsReadInput): Promise<void> {
    const input = validate(MarkCommentsReadSchema, params);

    await withRoutineErrors(async () => {
      await loadCommentTask(this.marks, input.accessibleOwners, input.taskId);

      const items = await this.comments.list(input.taskId, input.dueDate);
      const newest = items.reduce<Date | null>(
        (latest, item) => (latest === null || item.createdAt > latest ? item.createdAt : latest),
        null,
      );

      if (newest === null) {
        return;
      }

      await this.comments.markRead(
        input.taskId,
        input.dueDate,
        input.userId,
        input.lastReadAt > newest ? newest : input.lastReadAt,
      );
    });
  }
}
