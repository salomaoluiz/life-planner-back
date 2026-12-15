import { Inject } from '@nestjs/common';

import { loadWritableAccount } from '@finance/application/service/SettlementAccount';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface UpdateSettlementRowInput {
  accessibleOwners: OwnerAccess[];
  accountId: string;
  currency: string;
  date: string;
  notes: null | string;
  transactionId: string;
  value: number;
}

// Spec 160 FR 26: value, date, account and notes of a CREATE row follow the settlement (direction never changes).
export class UpdateSettlementRowUseCase implements UseCaseWithParams<
  UpdateSettlementRowInput,
  string
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: UpdateSettlementRowInput): Promise<string> {
    const account = await loadWritableAccount(
      this.repository,
      params.accessibleOwners,
      params.accountId,
      params.currency,
    );

    await this.repository.updateRow(params.transactionId, {
      accountId: account.id,
      date: params.date,
      notes: params.notes,
      value: params.value,
    });

    return account.name;
  }
}
