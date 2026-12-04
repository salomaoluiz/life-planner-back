import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { TripLookupsInput, TripLookupsSchema } from '@travel/application/dto/Trip';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripLookup } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';

// Spec 144 rule 20: one query; a trip the caller cannot read is never returned (the row shows no chip).
export class GetTripLookupsUseCase implements UseCaseWithParams<TripLookupsInput, TripLookup[]> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: TripLookupsInput): Promise<TripLookup[]> {
    const input = validate(TripLookupsSchema, params);
    const found = await this.trips.findLookups([...new Set(input.ids)]);

    return found.filter((trip) => hasOwnerAccess(input.accessibleOwners, trip));
  }
}
