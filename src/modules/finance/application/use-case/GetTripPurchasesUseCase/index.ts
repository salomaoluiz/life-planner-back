import { Inject } from '@nestjs/common';

import { IFinanceTransferRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripPurchasesInput {
  // Only the accounts the caller can read (the API filtered them): nothing else is ever returned.
  accountIds: string[];
  tripId: string;
}
export interface TripWalletTransfer {
  amountIn: null | number;
  amountOut: number;
  currencyIn: string;
  currencyOut: string;
  date: string;
  fee: number;
  fromAccountId: null | string;
  id: string;
  toAccountId: null | string;
}

// Spec 162 FR 6, 8: the transfers linked to the trip that leave or enter a wallet, in ONE read. The API tells a purchase
// (BRL → wallet) from an exchange back (wallet → BRL) and from other transfers.
export class GetTripPurchasesUseCase implements UseCaseWithParams<
  GetTripPurchasesInput,
  TripWalletTransfer[]
> {
  constructor(
    @Inject('IFinanceTransferRepository')
    private readonly transferRepository: IFinanceTransferRepository,
  ) {}

  async execute(params: GetTripPurchasesInput): Promise<TripWalletTransfer[]> {
    const transfers = await this.transferRepository.findTripTransfers(
      params.tripId,
      params.accountIds,
    );

    return transfers.map((transfer) => ({
      amountIn: transfer.amountIn,
      amountOut: transfer.amountOut,
      currencyIn: transfer.currencyIn,
      currencyOut: transfer.currencyOut,
      date: transfer.dateOut,
      fee: transfer.fee ?? 0,
      fromAccountId: transfer.fromAccountId,
      id: transfer.id,
      toAccountId: transfer.toAccountId,
    }));
  }
}
