import { Inject } from '@nestjs/common';

import {
  EndManagedRecurrencesInput,
  EndManagedRecurrencesSchema,
} from '@finance/application/dto/ManagedRecurrence';
import { MaterializationGate } from '@finance/application/service/MaterializationGate';
import { IFinanceRecurrenceRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 188 FR 4 (034 FR 34): ends the ACTIVE series the tasks (or routines) drive on the date of their last real occurrence;
// nothing is projected afterwards, real rows stay linked. `release` also clears the managed flag (before a task or routine
// delete, so the `ON DELETE SET NULL` of the task link never meets the CHECK).
export class EndManagedRecurrencesUseCase implements UseCaseWithParams<
  EndManagedRecurrencesInput,
  { ended: number }
> {
  constructor(
    @Inject(MaterializationGate)
    private readonly materializationGate: MaterializationGate,
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(params: EndManagedRecurrencesInput): Promise<{ ended: number }> {
    const input = validate(EndManagedRecurrencesSchema, params);
    const result = await this.recurrenceRepository.endManaged({
      reason: input.reason,
      release: input.release ?? false,
      routineIds: input.routineIds ?? [],
      taskIds: input.taskIds ?? [],
    });

    if (result.ownerIds.length > 0) {
      this.materializationGate.invalidate(result.ownerIds);
    }

    return { ended: result.ended };
  }
}
