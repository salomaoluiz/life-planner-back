import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IStockRepository, RoutineConsumptionValueGroup } from '@stock/domain/repository';

export interface GetRoutineConsumptionValuesInput {
  // Inclusive local calendar days (YYYY-MM-DD) in `timeZone`.
  from: string;
  // The task ids of a routine the caller already proved readable (no owner filter here).
  taskIds: string[];
  timeZone: string;
  to: string;
}

// Spec 187 FR 16: what the routine tasks took from the stock, by local month and currency, outside the finance total.
// The API converts the groups (one rates call serves finance and stock).
export class GetRoutineConsumptionValuesUseCase implements UseCaseWithParams<
  GetRoutineConsumptionValuesInput,
  { groups: RoutineConsumptionValueGroup[] }
> {
  constructor(
    @Inject('IStockRepository')
    private readonly stockRepository: IStockRepository,
  ) {}

  async execute(
    params: GetRoutineConsumptionValuesInput,
  ): Promise<{ groups: RoutineConsumptionValueGroup[] }> {
    if (params.taskIds.length === 0) {
      return { groups: [] };
    }

    return { groups: await this.stockRepository.findRoutineConsumptionValues(params) };
  }
}
