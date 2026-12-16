import { Inject } from '@nestjs/common';

import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RecurrenceStatus } from '@finance/domain/enum';
import { IFinanceRecurrenceRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTransferSeriesInput {
  accessibleOwners: OwnerAccess[];
  id: string;
}
export interface TransferSeriesSummary {
  // Native currency cents of the origin account.
  amount: number;
  currency: string;
  dayOfMonth: number;
  endDate: null | string;
  ended: boolean;
  fromAccountName: string;
  id: string;
  isTransfer: boolean;
  owner: { owner: OwnerAccess['owner']; ownerId: string };
  startDate: string;
  toAccountId: null | string;
  toAccountName: null | string;
}

// Spec 161 FR 15, 17, 18: a series read by id for the goal's transfer block. `undefined` when it does not exist or the
// caller cannot read it; `isTransfer` false for an ordinary series (the goal refuses it, 422 NOT_TRANSFER).
export class GetTransferSeriesUseCase implements UseCaseWithParams<
  GetTransferSeriesInput,
  TransferSeriesSummary | undefined
> {
  constructor(
    @Inject('IFinanceRecurrenceRepository')
    private readonly recurrenceRepository: IFinanceRecurrenceRepository,
  ) {}

  async execute(params: GetTransferSeriesInput): Promise<TransferSeriesSummary | undefined> {
    const series = await this.recurrenceRepository.findById(params.id);

    if (!series || !hasOwnerAccess(params.accessibleOwners, series)) {
      return undefined;
    }

    return {
      amount: series.value,
      currency: series.currency,
      dayOfMonth: Number(series.startDate.slice(8, 10)),
      endDate: series.endDate,
      ended: series.status !== RecurrenceStatus.ACTIVE,
      fromAccountName: series.account?.name ?? '',
      id: series.id,
      isTransfer: series.toAccountId !== null,
      owner: { owner: series.owner, ownerId: series.ownerId },
      startDate: series.startDate,
      toAccountId: series.toAccountId,
      toAccountName: series.toAccount?.name ?? null,
    };
  }
}
