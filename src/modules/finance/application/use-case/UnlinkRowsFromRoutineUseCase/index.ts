import { Inject } from '@nestjs/common';

import { UnlinkRowsFromRoutineInput } from '@finance/application/dto/RoutineLink';
import { resolveLinkedRowScope } from '@finance/application/service/RoutineRowAccess';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 187 rule 12: the row leaves the routine, never Finances. Family rows: any member who can edit; a personal row:
// its owner. Unlinking clears the task too.
export class UnlinkRowsFromRoutineUseCase implements UseCaseWithParams<
  UnlinkRowsFromRoutineInput,
  void
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: UnlinkRowsFromRoutineInput): Promise<void> {
    const scope = await resolveLinkedRowScope(this.routineRepository, params);

    await this.routineRepository.unlinkRow(params.routine.id, params.rowId, scope);
  }
}
