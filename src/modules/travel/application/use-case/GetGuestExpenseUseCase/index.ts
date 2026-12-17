import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { GuestExpenseEntity, TripShareEntity } from '@travel/domain/entity/TripSplitEntity';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface GetGuestExpenseInput {
  accessibleOwners: OwnerAccess[];
  id: string;
}
export interface GuestExpenseResult {
  expense: GuestExpenseEntity;
  share: null | TripShareEntity;
}

// Spec 159 section 7: one guest expense with its share, for whoever reads the trip.
export class GetGuestExpenseUseCase implements UseCaseWithParams<
  GetGuestExpenseInput,
  GuestExpenseResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: GetGuestExpenseInput): Promise<GuestExpenseResult> {
    const expense = await this.split.findGuestExpense(params.id);

    if (!expense) {
      throw new NotFoundException();
    }

    requirePlanned(await loadReadableTrip(this.trips, params.accessibleOwners, expense.tripId));

    const shares = await this.split.findShares(expense.tripId);

    return { expense, share: shares.find((share) => share.target.id === expense.id) ?? null };
  }
}
