import { Inject } from '@nestjs/common';

import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface ReleaseSettlementRowInput {
  previousCategoryId: null | string;
  transactionId: string;
}

// Spec 160 FR 27: a LINK row goes back to its category (when still usable) and loses the lock; it keeps the trip.
export class ReleaseSettlementRowUseCase implements UseCaseWithParams<
  ReleaseSettlementRowInput,
  void
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: ReleaseSettlementRowInput): Promise<void> {
    await this.repository.releaseRow({
      id: params.transactionId,
      previousCategoryId: params.previousCategoryId,
    });
  }
}
