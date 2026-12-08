import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ItineraryItemIdInput, ItineraryItemIdSchema } from '@travel/application/dto/Itinerary';
import { dayItems, loadItemOfTrip } from '@travel/application/service/ItineraryAccess';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripItineraryItemKind } from '@travel/domain/enum';
import { ITripItineraryRepository, ITripRepository } from '@travel/domain/repository';

// Spec 150 section 4: whoever can write the trip deletes its items; the day is renumbered (dense positions).
export class DeleteItineraryItemUseCase implements UseCaseWithParams<ItineraryItemIdInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  async execute(params: ItineraryItemIdInput): Promise<void> {
    const input = validate(ItineraryItemIdSchema, params);
    const { item, trip } = await loadItemOfTrip(
      this.itinerary,
      this.trips,
      input.accessibleOwners,
      input.id,
    );

    if (item.kind === TripItineraryItemKind.BOOKING) {
      throw tripRefusal('ITINERARY_BOOKING_ITEM', 'A booking item is changed in its booking');
    }

    await this.itinerary.withTripLock(trip.id, async () => {
      await this.itinerary.deleteItem(item.id);

      const rest = dayItems(await this.itinerary.listItems(trip.id), item.day);

      await this.itinerary.setOrder(rest.map((entry) => entry.id));
    });
  }
}
