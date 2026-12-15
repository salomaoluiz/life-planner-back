import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface DeleteGuestExpenseInput {
  accessibleOwners: OwnerAccess[];
  id: string;
}

// Spec 159 section 7: deletes a guest expense (its share goes with it).
export class DeleteGuestExpenseUseCase implements UseCaseWithParams<DeleteGuestExpenseInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: DeleteGuestExpenseInput): Promise<void> {
    const stored = await this.split.findGuestExpense(params.id);

    if (!stored) {
      throw new NotFoundException();
    }

    await loadWritableSplitContext(this.trips, this.split, params.accessibleOwners, stored.tripId);
    await this.split.deleteGuestExpense(params.id);
  }
}
