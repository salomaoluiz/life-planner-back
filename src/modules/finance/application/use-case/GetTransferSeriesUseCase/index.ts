import { Inject } from '@nestjs/common';

import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RecurrenceStatus } from '@finance/domain/enum';
import {
  IFinanceRecurrenceRepository,
  IFinanceTransferRepository,
} from '@finance/domain/repository';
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
  // The transfer of the next unpaid occurrence (else the latest one) the "Adjust" edit opens with scope THIS_AND_NEXT.
  nextTransferId: null | string;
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
    @Inject('IFinanceTransferRepository')
    private readonly transferRepository: IFinanceTransferRepository,
  ) {}

  async execute(params: GetTransferSeriesInput): Promise<TransferSeriesSummary | undefined> {
    const series = await this.recurrenceRepository.findById(params.id);

    if (!series || !hasOwnerAccess(params.accessibleOwners, series)) {
      return undefined;
    }

    // The transfers of the series (a transfer row carries the series id, the finance rows of its sides do not).
    const occurrences = series.toAccountId
      ? [...(await this.transferRepository.findSeriesTransfersFrom(series.id, 1))].sort((a, b) =>
          a.dateOut.localeCompare(b.dateOut),
        )
      : [];
    const next = occurrences.find((row) => !row.paid) ?? occurrences[occurrences.length - 1];

    return {
      amount: series.value,
      currency: series.currency,
      dayOfMonth: Number(series.startDate.slice(8, 10)),
      endDate: series.endDate,
      ended: series.status !== RecurrenceStatus.ACTIVE,
      fromAccountName: series.account?.name ?? '',
      id: series.id,
      isTransfer: series.toAccountId !== null,
      nextTransferId: next?.id ?? null,
      owner: { owner: series.owner, ownerId: series.ownerId },
      startDate: series.startDate,
      toAccountId: series.toAccountId,
      toAccountName: series.toAccount?.name ?? null,
    };
  }
}
