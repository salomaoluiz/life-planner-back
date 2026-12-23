import { Inject } from '@nestjs/common';

import { IRoutineSwapRepository, SwapTaskRef } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 177: what a request shows of its occurrences (task, routine, time, weight): one read for any number of tasks.
export class GetSwapTaskRefsUseCase implements UseCaseWithParams<
  { taskIds: string[] },
  Map<string, SwapTaskRef>
> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(input: { taskIds: string[] }): Promise<Map<string, SwapTaskRef>> {
    return this.swaps.findTaskRefs([...new Set(input.taskIds)]);
  }
}
