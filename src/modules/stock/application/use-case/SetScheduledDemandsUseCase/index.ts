import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetScheduledDemandsInput,
  SetScheduledDemandsSchema,
} from '@stock/application/dto/RoutineStockReads';
import { IStockDemandRepository, IStockRepository } from '@stock/domain/repository';
import { todayUtc } from '@stock/domain/service/Today';

// Spec 186: makes `rows` the complete set of scheduled demand of `sources` (the routine tasks that were saved or removed), then
// recomputes the forecast and the automatic list rows of every item that lost or gained a row, in the caller's transaction.
export class SetScheduledDemandsUseCase implements UseCaseWithParams<
  SetScheduledDemandsInput,
  void
> {
  constructor(
    @Inject('IStockDemandRepository')
    private readonly demandRepository: IStockDemandRepository,
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
  ) {}

  async execute(params: SetScheduledDemandsInput): Promise<void> {
    const input = validate(SetScheduledDemandsSchema, params);

    if (input.sources.length === 0) {
      return;
    }

    const { touchedItemIds } = await this.demandRepository.replaceForSources(
      input.sources,
      input.rows,
    );

    if (touchedItemIds.length > 0) {
      await this.stockRepository.refreshForecasts(touchedItemIds, todayUtc());
    }
  }
}
