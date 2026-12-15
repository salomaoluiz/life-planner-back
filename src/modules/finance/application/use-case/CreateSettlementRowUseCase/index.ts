import { Inject } from '@nestjs/common';

import { loadWritableAccount } from '@finance/application/service/SettlementAccount';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { IFinanceSettlementRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface CreateSettlementRowInput {
  accessibleOwners: OwnerAccess[];
  accountId: string;
  currency: string;
  date: string;
  description: string;
  direction: SettlementDirection;
  notes: null | string;
  tripId: string;
  value: number;
}
export interface SettlementRowResult {
  accountId: string;
  accountName: string;
  transactionId: string;
}

// Spec 160 FR 8: one paid account row with the settlement category, linked to the trip and locked. The caller runs it
// inside the same transaction as the settlement.
export class CreateSettlementRowUseCase implements UseCaseWithParams<
  CreateSettlementRowInput,
  SettlementRowResult
> {
  constructor(
    @Inject('IFinanceSettlementRepository')
    private readonly repository: IFinanceSettlementRepository,
  ) {}

  async execute(params: CreateSettlementRowInput): Promise<SettlementRowResult> {
    const account = await loadWritableAccount(
      this.repository,
      params.accessibleOwners,
      params.accountId,
      params.currency,
    );
    const transactionId = await this.repository.createRow({
      accountId: account.id,
      date: params.date,
      description: params.description,
      direction: params.direction,
      notes: params.notes,
      tripId: params.tripId,
      value: params.value,
    });

    return { accountId: account.id, accountName: account.name, transactionId };
  }
}
