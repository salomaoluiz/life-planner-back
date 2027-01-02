import { Inject } from '@nestjs/common';

import {
  CountRoutineCommentsInput,
  CountRoutineCommentsSchema,
} from '@routine/application/dto/Comment';
import { RoutineCommentTotals } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { IRoutineCommentRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 190 FR 22-23: the comments of a routine and of each of its tasks (delete and move confirmations, `GET /routines/:id`).
export class CountRoutineCommentsUseCase implements UseCaseWithParams<
  CountRoutineCommentsInput,
  Map<string, RoutineCommentTotals>
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
  ) {}

  async execute(params: CountRoutineCommentsInput): Promise<Map<string, RoutineCommentTotals>> {
    const input = validate(CountRoutineCommentsSchema, params);

    return input.routineIds.length === 0
      ? new Map()
      : this.comments.countByRoutines(input.routineIds);
  }
}
