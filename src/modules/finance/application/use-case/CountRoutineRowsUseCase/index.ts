import { Inject } from '@nestjs/common';

import { CountRoutineRowsInput } from '@finance/application/dto/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 187 FR 24-25: ONE grouped statement gives the routine count and the count per task (the delete confirmations).
export class CountRoutineRowsUseCase implements UseCaseWithParams<
  CountRoutineRowsInput,
  { byTask: Record<string, number>; total: number }
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(
    params: CountRoutineRowsInput,
  ): Promise<{ byTask: Record<string, number>; total: number }> {
    const { byTask, total } = await this.routineRepository.countRows(params.routineId);

    return { byTask: Object.fromEntries(byTask), total };
  }
}
