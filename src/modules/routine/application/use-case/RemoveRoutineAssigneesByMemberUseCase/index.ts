import { Inject } from '@nestjs/common';

import { RemoveAssigneesInput, RemoveAssigneesSchema } from '@routine/application/dto/Routine';
import { IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 section 4: a member who leaves or is removed loses their assignee rows on the family's tasks (a task with
// no assignee means "any member"). Returns the rows deleted.
export class RemoveRoutineAssigneesByMemberUseCase implements UseCaseWithParams<
  RemoveAssigneesInput,
  number
> {
  constructor(@Inject('IRoutineRepository') private readonly routines: IRoutineRepository) {}

  async execute(params: RemoveAssigneesInput): Promise<number> {
    const input = validate(RemoveAssigneesSchema, params);

    return this.routines.deleteAssigneesByMember(input.familyId, input.userId);
  }
}
