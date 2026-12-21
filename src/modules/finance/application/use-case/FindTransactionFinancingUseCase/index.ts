import { Inject } from '@nestjs/common';

import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 167 FR 15: the financing a payment row pays (null when it pays none), read before a delete.
export class FindTransactionFinancingUseCase implements UseCaseWithParams<
  { transactionId: string },
  null | string
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
  ) {}

  async execute(params: { transactionId: string }): Promise<null | string> {
    return this.financingRepository.findFinancingIdOfTransaction(params.transactionId);
  }
}
