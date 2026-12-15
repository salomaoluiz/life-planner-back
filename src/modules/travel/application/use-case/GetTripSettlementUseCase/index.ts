import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { ITripRepository, ITripSettlementRepository } from '@travel/domain/repository';

export interface GetTripSettlementInput {
  accessibleOwners: OwnerAccess[];
  id: string;
  // Edit and delete need a writable trip (archived family and CANCELLED trip answer 422).
  write: boolean;
}

// Spec 160 section 4: a settlement is read or written by whoever reads or writes its trip.
export class GetTripSettlementUseCase implements UseCaseWithParams<
  GetTripSettlementInput,
  TripSettlementEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSettlementRepository') private readonly settlements: ITripSettlementRepository,
  ) {}

  async execute(params: GetTripSettlementInput): Promise<TripSettlementEntity> {
    const settlement = await this.settlements.find(params.id);

    if (!settlement) {
      throw new NotFoundException();
    }

    if (params.write) {
      await loadWritableTrip(this.trips, params.accessibleOwners, settlement.tripId);
    } else {
      await loadReadableTrip(this.trips, params.accessibleOwners, settlement.tripId);
    }

    return settlement;
  }
}
