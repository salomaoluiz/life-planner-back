import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import {
  TripSettlementEntity,
  TripSettlementInput,
} from '@travel/domain/entity/TripSettlementEntity';
import { MAX_SETTLEMENTS } from '@travel/domain/enum';
import { ITripSettlementRepository } from '@travel/domain/repository';

export interface CreateTripSettlementInput {
  input: TripSettlementInput;
  tripId: string;
  userId: string;
}

// Spec 160 FR 3: at most 500 settlements per trip. The caller wrote the finance row (if any) in the same transaction.
export class CreateTripSettlementUseCase implements UseCaseWithParams<
  CreateTripSettlementInput,
  TripSettlementEntity
> {
  constructor(
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: CreateTripSettlementInput): Promise<TripSettlementEntity> {
    if ((await this.settlements.count(params.tripId)) >= MAX_SETTLEMENTS) {
      throw new UnprocessableEntityException({
        code: 'SETTLEMENT_LIMIT',
        limit: MAX_SETTLEMENTS,
        message: 'A trip holds up to 500 settlements',
        statusCode: 422,
      });
    }

    return this.settlements.create(params.tripId, params.input, params.userId);
  }
}
