import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { ITripSettlementRepository } from '@travel/domain/repository';

// Spec 160 FR 27: deletes the settlement; the API cleans the finance row in the same transaction.
export class DeleteTripSettlementUseCase implements UseCaseWithParams<{ id: string }, void> {
  constructor(
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: { id: string }): Promise<void> {
    await this.settlements.delete(params.id);
  }
}
