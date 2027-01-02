import { Inject } from '@nestjs/common';

import { CommentCountsInput, CommentCountsSchema } from '@routine/application/dto/Comment';
import { OccurrenceCommentCount } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { IRoutineCommentRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 190 FR 13-14: ONE grouped statement for the occurrences a read shows. Personal routines are never unread.
export class GetOccurrenceCommentCountsUseCase implements UseCaseWithParams<
  CommentCountsInput,
  Map<string, OccurrenceCommentCount>
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
  ) {}

  async execute(params: CommentCountsInput): Promise<Map<string, OccurrenceCommentCount>> {
    const input = validate(CommentCountsSchema, params);

    if (input.pairs.length === 0) {
      return new Map();
    }

    const counts = await this.comments.countByOccurrences(input.pairs, input.viewerId);
    const personal = new Set(input.personalTaskIds);

    return new Map(
      Array.from(counts, ([key, value]) => [
        key,
        personal.has(key.split('|')[0]) ? { ...value, unread: false } : value,
      ]),
    );
  }
}
