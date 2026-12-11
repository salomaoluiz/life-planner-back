import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  CreateChecklistItemsInput,
  CreateChecklistItemsSchema,
} from '@travel/application/dto/Checklist';
import { limitRefusal, loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { MAX_CHECKLIST_ITEMS } from '@travel/domain/enum';
import { ITripChecklistRepository, ITripRepository } from '@travel/domain/repository';
import { expandItems } from '@travel/domain/service/ChecklistApply';

// Spec 155 FR 1, 3, 4: one item, or one per traveler of the trip at that moment; 200 per trip, checked for the whole
// batch under the trip lock so nothing is written when it does not fit.
export class CreateChecklistItemsUseCase implements UseCaseWithParams<
  CreateChecklistItemsInput,
  { items: TripChecklistItemEntity[]; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(
    params: CreateChecklistItemsInput,
  ): Promise<{ items: TripChecklistItemEntity[]; trip: TripEntity }> {
    const input = validate(CreateChecklistItemsSchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);

    if (input.travelerId && !trip.travelers.some((traveler) => traveler.id === input.travelerId)) {
      throw tripRefusal(
        'CHECKLIST_TRAVELER_INVALID',
        'The responsible is not a traveler of this trip',
      );
    }

    const batch = expandItems(
      {
        daysBefore: input.daysBefore ?? null,
        group: input.group,
        notes: input.notes ?? null,
        perTraveler: input.perTraveler ?? false,
        title: input.title,
      },
      trip.travelers,
    ).map((item) => ({ ...item, travelerId: input.travelerId ?? item.travelerId }));

    const items = await this.checklist.withTripLock(trip.id, async () => {
      const count = (await this.checklist.countByTrip(trip.id)) + batch.length;

      if (count > MAX_CHECKLIST_ITEMS) {
        throw limitRefusal({ count, limit: MAX_CHECKLIST_ITEMS });
      }

      return this.checklist.createMany(trip.id, batch, input.userId);
    });

    return { items, trip };
  }
}
