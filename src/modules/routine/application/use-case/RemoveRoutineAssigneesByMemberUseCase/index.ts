import { Inject } from '@nestjs/common';

import { RemoveAssigneesInput, RemoveAssigneesSchema } from '@routine/application/dto/Routine';
import { IRoutineRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { afterMemberLeaves } from '@routine/domain/service/RotationRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 173 section 4: a member who leaves or is removed loses their assignee rows on the family's tasks (a task with
// no assignee means "any member"). Spec 175 FR 14: their rotations are re-anchored in one locked transaction (the next
// person takes the turn, one left becomes the single assignee, none left means "any member"). Spec 177 FR 18 adds the swap
// requests, dismissals and overrides of the member. Returns the rows changed.
export class RemoveRoutineAssigneesByMemberUseCase implements UseCaseWithParams<
  RemoveAssigneesInput,
  number
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: RemoveAssigneesInput): Promise<number> {
    const input = validate(RemoveAssigneesSchema, params);

    const removed = await this.routines.deleteAssigneesByMember(input.familyId, input.userId);
    const reanchored = await this.routines.reanchorRotationsOfMember(
      input.familyId,
      input.userId,
      (task) => afterMemberLeaves({ clock: { today: input.today }, task, userId: input.userId }),
    );

    // Spec 177 FR 18: their OPEN requests (sent or received) are cancelled, their dismissals dropped and the overrides to them
    // deleted (the date falls back to the computed owner); overrides where they were only the previous owner stay.
    const cancelled = await this.swaps.cancelOpenForMember(input.familyId, input.userId);
    const dismissals = await this.swaps.deleteDismissalsByUser(input.familyId, input.userId);
    const overrides = await this.swaps.deleteOverridesByUser(input.familyId, input.userId);

    return removed + reanchored + cancelled + dismissals + overrides;
  }
}
