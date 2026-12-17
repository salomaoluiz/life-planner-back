import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { AssertTripLinkableInput, AssertTripLinkableSchema } from '@travel/application/dto/Trip';
import { ensureOwnerWritable, requirePlanned } from '@travel/application/service/TripAccess';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';

// Spec 144 rule 8: `404 TRIP_NOT_FOUND` for a trip the caller cannot read, `422` for a write on an archived family
// (any status of the trip allows links, rule 10).
export class AssertTripLinkableUseCase implements UseCaseWithParams<
  AssertTripLinkableInput,
  TripEntity
> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: AssertTripLinkableInput): Promise<TripEntity> {
    const input = validate(AssertTripLinkableSchema, params);
    const trip = await this.trips.findById(input.id);

    if (!trip || !hasOwnerAccess(input.accessibleOwners, trip)) {
      throw new NotFoundException({
        code: 'TRIP_NOT_FOUND',
        message: 'Trip not found',
        statusCode: 404,
      });
    }

    requirePlanned(trip);

    if (input.write) {
      ensureOwnerWritable(input.accessibleOwners, trip);
    }

    return trip;
  }
}
