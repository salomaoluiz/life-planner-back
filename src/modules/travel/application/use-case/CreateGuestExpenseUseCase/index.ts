import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitWriteInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import {
  GuestExpenseFields,
  toGuestExpenseInput,
} from '@travel/application/service/TripSplitContext/guest';
import { GuestExpenseEntity } from '@travel/domain/entity/TripSplitEntity';
import { MAX_GUEST_EXPENSES } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export type CreateGuestExpenseInput = GuestExpenseFields & SplitWriteInput;

// Spec 159 FR 15 to 18: records an expense paid by a guest; it is always shared and lives only in the trip.
export class CreateGuestExpenseUseCase implements UseCaseWithParams<
  CreateGuestExpenseInput,
  GuestExpenseEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: CreateGuestExpenseInput): Promise<GuestExpenseEntity> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );
    const input = toGuestExpenseInput(context, params);

    if ((await this.split.countGuestExpenses(params.tripId)) >= MAX_GUEST_EXPENSES) {
      throw tripRefusal('GUEST_EXPENSE_LIMIT', 'A trip holds up to 500 expenses paid by others');
    }

    return this.split.createGuestExpense(params.tripId, input, params.share, params.userId);
  }
}
