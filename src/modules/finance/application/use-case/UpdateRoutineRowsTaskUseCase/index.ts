import { Inject } from '@nestjs/common';

import { UpdateRoutineRowsTaskInput } from '@finance/application/dto/RoutineLink';
import { resolveLinkedRowScope } from '@finance/application/service/RoutineRowAccess';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface UpdateRoutineRowsTaskResult {
  updated: number;
}

// Spec 187 rule 13: the same checks as an unlink; the task (already validated against the routine by the caller)
// replaces the current one, or is cleared with null. The routine stays.
export class UpdateRoutineRowsTaskUseCase implements UseCaseWithParams<
  UpdateRoutineRowsTaskInput,
  UpdateRoutineRowsTaskResult
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(params: UpdateRoutineRowsTaskInput): Promise<UpdateRoutineRowsTaskResult> {
    const scope = await resolveLinkedRowScope(this.routineRepository, params);
    const updated = await this.routineRepository.updateRowTask(
      params.routine.id,
      params.rowId,
      params.taskId,
      scope,
    );

    return { updated };
  }
}
