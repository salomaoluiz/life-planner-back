import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';

import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { isQuantityValid, PackingQuantityFields } from '@travel/domain/service/PackingQuantity';

export { canWriteTrip, loadWritableTrip } from '@travel/application/service/ChecklistAccess';

// FR 9: the quantity fields must fit the mode (the item after the change, for an update).
export function assertQuantity(fields: PackingQuantityFields): void {
  if (!isQuantityValid(fields)) {
    throw new BadRequestException('The quantity does not match the quantity mode');
  }
}
// FR 3: 422 with the limit and the count the batch would reach.
export function packingLimitRefusal(error: {
  count: number;
  limit: number;
}): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'TRIP_PACKING_LIMIT',
    count: error.count,
    limit: error.limit,
    message: 'A trip holds up to 300 packing items',
    statusCode: 422,
  });
}
// Section 4: a whose must be a traveler of the same trip.
export function assertTraveler(trip: Pick<TripEntity, 'travelers'>, travelerId?: null | string) {
  if (travelerId && !trip.travelers.some((traveler) => traveler.id === travelerId)) {
    throw tripRefusal('PACKING_TRAVELER_INVALID', 'The whose is not a traveler of this trip');
  }
}
