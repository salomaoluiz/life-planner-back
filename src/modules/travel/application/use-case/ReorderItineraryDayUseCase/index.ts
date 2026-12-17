import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ReorderItineraryDayInput,
  ReorderItineraryDaySchema,
} from '@travel/application/dto/Itinerary';
import { dayItems, staleOrder } from '@travel/application/service/ItineraryAccess';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { ITripItineraryRepository, ITripRepository } from '@travel/domain/repository';
import { reorder } from '@travel/domain/service/ItineraryOrder';

// Spec 150 FR 9: the client sends the full new order of a day; it must be exactly the current items (409 otherwise).
// Records no history.
export class ReorderItineraryDayUseCase implements UseCaseWithParams<
  ReorderItineraryDayInput,
  { date: string; items: string[] }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  async execute(params: ReorderItineraryDayInput): Promise<{ date: string; items: string[] }> {
    const input = validate(ReorderItineraryDaySchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    return this.itinerary.withTripLock(trip.id, async () => {
      const current = dayItems(await this.itinerary.listItems(trip.id), input.date).map(
        (item) => item.id,
      );
      const order = reorder(current, input.itemIds);

      if (!order) {
        throw staleOrder();
      }

      await this.itinerary.setOrder(order);

      return { date: input.date, items: order };
    });
  }
}
