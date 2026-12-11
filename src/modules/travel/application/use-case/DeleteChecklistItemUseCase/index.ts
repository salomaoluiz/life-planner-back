import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ChecklistItemRefInput, ChecklistItemRefSchema } from '@travel/application/dto/Checklist';
import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { ITripChecklistRepository, ITripRepository } from '@travel/domain/repository';

// Spec 155 section 7: `DELETE /checklist-items/:itemId`. An item of an unreadable trip is a 404.
export class DeleteChecklistItemUseCase implements UseCaseWithParams<ChecklistItemRefInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripChecklistRepository') private readonly checklist: ITripChecklistRepository,
  ) {}

  async execute(params: ChecklistItemRefInput): Promise<void> {
    const input = validate(ChecklistItemRefSchema, params);
    const current = await this.checklist.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }

    await loadWritableTrip(this.trips, input.accessibleOwners, current.tripId);
    await this.checklist.deleteById(current.id);
  }
}
