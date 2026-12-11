import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UnpackInput, UnpackSchema } from '@travel/application/dto/Packing';
import { assertTraveler, loadWritableTrip } from '@travel/application/service/PackingAccess';
import { PackingScope } from '@travel/domain/entity/TripPackingItemEntity';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';

function scopeOf(scope: 'ALL' | 'SHARED' | 'TRAVELER', travelerId?: string): PackingScope {
  if (scope === 'ALL') {
    return undefined;
  }

  return scope === 'SHARED' ? null : travelerId;
}

// Spec 156 FR 13: "Repack for the return" clears `packed_*` of the items in scope in ONE statement. Records nothing.
export class UnpackTripItemsUseCase implements UseCaseWithParams<
  UnpackInput,
  { unpacked: number }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(params: UnpackInput): Promise<{ unpacked: number }> {
    const input = validate(UnpackSchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);

    assertTraveler(trip, input.travelerId);

    return { unpacked: await this.packing.unpack(trip.id, scopeOf(input.scope, input.travelerId)) };
  }
}
