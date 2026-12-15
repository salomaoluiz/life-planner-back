import { Inject } from '@nestjs/common';

import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 160 FR 27: the row of a CREATE settlement is deleted with it, the ledger follows.
export class DeleteSettlementRowUseCase implements UseCaseWithParams<
  { transactionId: string },
  void
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: { transactionId: string }): Promise<void> {
    await this.repository.deleteRow(params.transactionId);
  }
}
