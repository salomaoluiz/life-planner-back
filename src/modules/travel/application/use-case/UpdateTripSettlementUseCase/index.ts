import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import {
  TripSettlementEntity,
  TripSettlementInput,
} from '@travel/domain/entity/TripSettlementEntity';
import { ITripSettlementRepository } from '@travel/domain/repository';

export interface UpdateTripSettlementInput {
  id: string;
  input: TripSettlementInput;
  userId: string;
}

// Spec 160 FR 26: persists the merged settlement; the API runs the finance row steps in the same transaction.
export class UpdateTripSettlementUseCase implements UseCaseWithParams<
  UpdateTripSettlementInput,
  TripSettlementEntity
> {
  constructor(
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: UpdateTripSettlementInput): Promise<TripSettlementEntity> {
    return this.settlements.update(params.id, params.input, params.userId);
  }
}
