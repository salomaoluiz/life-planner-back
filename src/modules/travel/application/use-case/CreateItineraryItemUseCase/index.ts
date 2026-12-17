import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateItineraryItemInput,
  CreateItineraryItemSchema,
} from '@travel/application/dto/Itinerary';
import { dayItems } from '@travel/application/service/ItineraryAccess';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripItineraryItemKind } from '@travel/domain/enum';
import {
  ITripItineraryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { insertAt, placeByTime } from '@travel/domain/service/ItineraryOrder';
import {
  isDayFull,
  isDayInRange,
  isTimeRangeValid,
  isTripFull,
} from '@travel/domain/service/ItineraryRules';

export interface CreatedItineraryItem {
  day: { date: string; items: string[] };
  item: TripItineraryItemEntity;
}

// Spec 150 FR 4 to 8, 10, 11: any trip status, a day inside the trip dates, limits 40 per day and 600 per trip; the
// position is the explicit one, else by time, else the end of the day. Runs under the lock of the trip.
export class CreateItineraryItemUseCase implements UseCaseWithParams<
  CreateItineraryItemInput,
  CreatedItineraryItem
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
  ) {}

  async execute(params: CreateItineraryItemInput): Promise<CreatedItineraryItem> {
    const input = validate(CreateItineraryItemSchema, params);
    const loaded = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    ensureOwnerWritable(input.accessibleOwners, loaded);
    const trip = requirePlanned(loaded);

    const startTime = input.startTime ?? null;
    const endTime = input.endTime ?? null;

    if (!isTimeRangeValid(startTime, endTime)) {
      throw tripRefusal('ITINERARY_TIME_INVALID', 'The end time must be later than the start time');
    }
    if (!isDayInRange(input.day, trip.startDate, trip.endDate)) {
      throw tripRefusal('ITINERARY_DAY_OUT_OF_RANGE', 'The day is outside the trip dates');
    }

    return this.itinerary.withTripLock(trip.id, async () => {
      if (input.kind === TripItineraryItemKind.PLACE) {
        const place = await this.places.findById(input.placeId ?? '');

        if (!place || place.tripId !== trip.id) {
          throw tripRefusal('ITINERARY_PLACE_INVALID', 'The place is not a place of this trip');
        }
      }
      if (isTripFull(await this.itinerary.countByTrip(trip.id))) {
        throw tripRefusal('ITINERARY_TRIP_LIMIT', 'A trip holds up to 600 itinerary items');
      }

      const current = dayItems(await this.itinerary.listItems(trip.id), input.day);

      if (isDayFull(current.filter((item) => item.kind !== TripItineraryItemKind.BOOKING).length)) {
        throw tripRefusal('ITINERARY_DAY_LIMIT', 'A day holds up to 40 items');
      }

      const created = await this.itinerary.createItem(
        trip.id,
        {
          day: input.day,
          endTime,
          kind: input.kind,
          notes: input.notes ?? null,
          placeId: input.placeId ?? null,
          startTime,
          title: input.title ?? null,
        },
        input.userId,
      );
      const index = input.position ?? placeByTime(current, startTime, current.length);
      const order = insertAt(
        current.map((item) => item.id),
        created.id,
        index,
      );

      await this.itinerary.setOrder(order);

      return {
        day: { date: input.day, items: order },
        item: { ...created, position: order.indexOf(created.id) },
      };
    });
  }
}
