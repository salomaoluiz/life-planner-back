import { Inject } from '@nestjs/common';

import {
  DeleteMemberCommentReadsInput,
  DeleteMemberCommentReadsSchema,
} from '@routine/application/dto/Comment';
import { IRoutineCommentRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 190 section 4: a member who leaves or is removed loses their read rows in the same transaction; their comments stay.
export class DeleteMemberCommentReadsUseCase implements UseCaseWithParams<
  DeleteMemberCommentReadsInput,
  void
> {
  constructor(
    @Inject('IRoutineCommentRepository') private readonly comments: IRoutineCommentRepository,
  ) {}

  async execute(params: DeleteMemberCommentReadsInput): Promise<void> {
    const input = validate(DeleteMemberCommentReadsSchema, params);

    await this.comments.deleteReadsByMember(input.familyId, input.userId);
  }
}
