import { Inject } from '@nestjs/common';

import { SettlementRowSummary } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 160 section 7: the account and owner of the rows settlements carry (one read for a whole page).
export class FindSettlementRowsUseCase implements UseCaseWithParams<
  { ids: string[] },
  SettlementRowSummary[]
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: { ids: string[] }): Promise<SettlementRowSummary[]> {
    return this.repository.findRows(params.ids);
  }
}
