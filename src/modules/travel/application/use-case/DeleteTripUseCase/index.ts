import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { DeleteTripInput, DeleteTripSchema } from '@travel/application/dto/Trip';
import { ensureOwnerWritable, loadReadableTrip } from '@travel/application/service/TripAccess';
import { ITripRepository } from '@travel/domain/repository';

// Spec 143 FR 24: destinations and travelers go with the trip.
export class DeleteTripUseCase implements UseCaseWithParams<DeleteTripInput, void> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: DeleteTripInput): Promise<void> {
    const input = validate(DeleteTripSchema, params);
    const trip = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, trip);
    await this.trips.deleteById(trip.id);
  }
}
