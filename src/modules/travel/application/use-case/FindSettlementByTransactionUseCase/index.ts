import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ITripSettlementRepository } from '@travel/domain/repository';

// Spec 160 FR 11: the settlement behind a locked finance row, so the app shows "Edit in the trip".
export class FindSettlementByTransactionUseCase implements UseCaseWithParams<
  { transactionId: string },
  { settlementId: string; tripId: string } | null
> {
  constructor(
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: {
    transactionId: string;
  }): Promise<{ settlementId: string; tripId: string } | null> {
    const settlement = await this.settlements.findByTransaction(params.transactionId);

    return settlement ? { settlementId: settlement.id, tripId: settlement.tripId } : null;
  }
}
