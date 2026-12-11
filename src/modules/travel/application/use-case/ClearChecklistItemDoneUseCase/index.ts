import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ChecklistItemRefInput, ChecklistItemRefSchema } from '@travel/application/dto/Checklist';
import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripChecklistRepository, ITripRepository } from '@travel/domain/repository';

// Spec 155 FR 8: unticks the item (idempotent). Records no activity (P11).
export class ClearChecklistItemDoneUseCase implements UseCaseWithParams<
  ChecklistItemRefInput,
  { item: TripChecklistItemEntity; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(
    params: ChecklistItemRefInput,
  ): Promise<{ item: TripChecklistItemEntity; trip: TripEntity }> {
    const input = validate(ChecklistItemRefSchema, params);
    const current = await this.checklist.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);

    return { item: await this.checklist.setDone(current.id, null), trip };
  }
}
