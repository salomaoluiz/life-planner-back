import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitWriteInput } from '@travel/application/dto/Split';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import {
  GuestExpenseFields,
  toGuestExpenseInput,
} from '@travel/application/service/TripSplitContext/guest';
import { GuestExpenseEntity } from '@travel/domain/entity/TripSplitEntity';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

export interface UpdateGuestExpenseInput extends Omit<SplitWriteInput, 'tripId'> {
  // The merged fields (the API applies the PATCH on the stored expense); `share` null keeps the stored one.
  fields: { share: GuestExpenseFields['share'] | null } & Omit<GuestExpenseFields, 'share'>;
  id: string;
}

// Spec 159 FR 15 to 17, section 7: PATCH of a guest expense, the share replaceable.
export class UpdateGuestExpenseUseCase implements UseCaseWithParams<
  UpdateGuestExpenseInput,
  GuestExpenseEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  private async currentShare(tripId: string, id: string): Promise<GuestExpenseFields['share']> {
    const shares = await this.split.findShares(tripId);
    const current = shares.find((share) => share.target.id === id);

    if (!current?.mode) {
      throw new NotFoundException();
    }

    return { mode: current.mode, people: current.people };
  }

  async execute(params: UpdateGuestExpenseInput): Promise<GuestExpenseEntity> {
    const stored = await this.split.findGuestExpense(params.id);

    if (!stored) {
      throw new NotFoundException();
    }

    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      stored.tripId,
    );
    const share = params.fields.share ?? (await this.currentShare(stored.tripId, params.id));
    const input = toGuestExpenseInput(context, { ...params.fields, share });

    return this.split.updateGuestExpense(
      params.id,
      input,
      params.fields.share ?? null,
      params.userId,
    );
  }
}
