import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  RenamePackingCategoryInput,
  RenamePackingCategorySchema,
} from '@travel/application/dto/Packing';
import { loadWritableTrip } from '@travel/application/service/PackingAccess';
import { ITripPackingRepository, ITripRepository } from '@travel/domain/repository';
import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';
import { cleanText } from '@travel/domain/service/PackingApply';

// Spec 156 FR 8: every item of the `from` category takes the `to` text and key in ONE statement; an existing `to`
// category absorbs them (merge). Items that then repeat stay as they are.
export class RenamePackingCategoryUseCase implements UseCaseWithParams<
  RenamePackingCategoryInput,
  { ids: string[]; updated: number }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripPackingRepository') private readonly packing: ITripPackingRepository,
  ) {}

  async execute(params: RenamePackingCategoryInput): Promise<{ ids: string[]; updated: number }> {
    const input = validate(RenamePackingCategorySchema, params);
    const trip = await loadWritableTrip(this.trips, input.accessibleOwners, input.tripId);
    const { ids } = await this.packing.renameCategory(trip.id, checklistTitleKey(input.from), {
      category: cleanText(input.to),
      categoryKey: checklistTitleKey(input.to),
    });

    if (ids.length === 0) {
      throw new NotFoundException();
    }

    return { ids, updated: ids.length };
  }
}
