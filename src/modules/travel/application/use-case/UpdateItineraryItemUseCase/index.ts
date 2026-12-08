import { BadRequestException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpdateItineraryItemInput,
  UpdateItineraryItemSchema,
} from '@travel/application/dto/Itinerary';
import { dayItems, loadItemOfTrip } from '@travel/application/service/ItineraryAccess';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripItineraryItemKind } from '@travel/domain/enum';
import {
  ITripItineraryRepository,
  ITripPlaceRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { moveTo, placeByTime } from '@travel/domain/service/ItineraryOrder';
import {
  isDayFull,
  isDayInRange,
  isKindConsistent,
  isTimeRangeValid,
} from '@travel/domain/service/ItineraryRules';

export interface UpdatedItineraryItem {
  days: { date: string; items: string[] }[];
  item: TripItineraryItemEntity;
}

// Spec 150 FR 4 to 11: edit and move. A move needs a day inside the trip dates; an item outside the dates can be
// edited in place. A start time that changes re-places the item by time unless `position` is sent.
export class UpdateItineraryItemUseCase implements UseCaseWithParams<
  UpdateItineraryItemInput,
  UpdatedItineraryItem
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
    @Inject('ITripPlaceRepository') private readonly places: ITripPlaceRepository,
  ) {}

  async execute(params: UpdateItineraryItemInput): Promise<UpdatedItineraryItem> {
    const input = validate(UpdateItineraryItemSchema, params);
    const { item: stored, trip } = await loadItemOfTrip(
      this.itinerary,
      this.trips,
      input.accessibleOwners,
      input.id,
    );

    if (stored.kind === TripItineraryItemKind.BOOKING) {
      throw tripRefusal('ITINERARY_BOOKING_ITEM', 'A booking item is changed in its booking');
    }

    return this.itinerary.withTripLock(trip.id, async () => {
      const item = await this.itinerary.findItem(input.id);

      if (!item) {
        throw new NotFoundException();
      }

      const next = {
        day: input.day ?? item.day,
        endTime: input.endTime === undefined ? item.endTime : input.endTime,
        kind: item.kind,
        notes: input.notes === undefined ? item.notes : input.notes,
        placeId: input.placeId ?? item.placeId,
        startTime: input.startTime === undefined ? item.startTime : input.startTime,
        title: input.title ?? item.title,
      };

      if (!isKindConsistent(next)) {
        throw new BadRequestException('The kind of an item cannot change');
      }
      if (!isTimeRangeValid(next.startTime, next.endTime)) {
        throw tripRefusal(
          'ITINERARY_TIME_INVALID',
          'The end time must be later than the start time',
        );
      }

      const moved = next.day !== item.day;

      if (moved && !isDayInRange(next.day, trip.startDate, trip.endDate)) {
        throw tripRefusal('ITINERARY_DAY_OUT_OF_RANGE', 'The day is outside the trip dates');
      }
      if (next.placeId !== item.placeId) {
        const place = await this.places.findById(next.placeId ?? '');

        if (!place || place.tripId !== trip.id) {
          throw tripRefusal('ITINERARY_PLACE_INVALID', 'The place is not a place of this trip');
        }
      }

      const all = await this.itinerary.listItems(trip.id);
      const source = dayItems(all, item.day).map((entry) => entry.id);
      const targetItems = moved ? dayItems(all, next.day) : dayItems(all, item.day);

      if (
        moved &&
        isDayFull(
          targetItems.filter((entry) => entry.kind !== TripItineraryItemKind.BOOKING).length,
        )
      ) {
        throw tripRefusal('ITINERARY_DAY_LIMIT', 'A day holds up to 40 items');
      }

      const saved = await this.itinerary.saveItem(item.id, next);
      const target = moved ? targetItems.map((entry) => entry.id) : source;
      const others = targetItems.filter((entry) => entry.id !== item.id);
      const current = source.indexOf(item.id);
      const timeChanged = next.startTime !== item.startTime;
      const fallback = moved ? target.length : current;
      let index = fallback;

      if (input.position !== undefined) {
        index = input.position;
      } else if (moved || timeChanged) {
        index = placeByTime(others, next.startTime, fallback);
      }

      const result = moveTo(source, target, item.id, index);

      if (moved || input.position !== undefined || timeChanged) {
        await this.itinerary.setOrder(result.target);
        if (moved) {
          await this.itinerary.setOrder(result.source);
        }
      }

      return {
        days: moved
          ? [
              { date: next.day, items: result.target },
              { date: item.day, items: result.source },
            ]
          : [{ date: item.day, items: result.target }],
        item: { ...saved, position: result.target.indexOf(item.id) },
      };
    });
  }
}
