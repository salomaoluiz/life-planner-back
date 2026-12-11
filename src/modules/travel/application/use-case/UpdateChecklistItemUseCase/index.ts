import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  UpdateChecklistItemInput,
  UpdateChecklistItemSchema,
} from '@travel/application/dto/Checklist';
import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripChecklistRepository, ITripRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 155 FR 1, section 7: any subset of title, group, notes, daysBefore and travelerId; `null` clears an optional.
export class UpdateChecklistItemUseCase implements UseCaseWithParams<
  UpdateChecklistItemInput,
  { item: TripChecklistItemEntity; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(
    params: UpdateChecklistItemInput,
  ): Promise<{ item: TripChecklistItemEntity; trip: TripEntity }> {
    const input = validate(UpdateChecklistItemSchema, params);
    const current = await this.checklist.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);

    if (input.travelerId && !trip.travelers.some((traveler) => traveler.id === input.travelerId)) {
      throw tripRefusal(
        'CHECKLIST_TRAVELER_INVALID',
        'The responsible is not a traveler of this trip',
      );
    }

    const item = await this.checklist.update(current.id, {
      ...(input.daysBefore === undefined ? {} : { daysBefore: input.daysBefore }),
      ...(input.group === undefined ? {} : { group: input.group }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.title === undefined
        ? {}
        : { title: input.title.replace(/\s+/g, ' '), titleKey: checklistTitleKey(input.title) }),
      ...(input.travelerId === undefined ? {} : { travelerId: input.travelerId }),
    });

    return { item, trip };
  }
}
