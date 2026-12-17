import { Inject, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetTripSavingsTransferInput,
  SetTripSavingsTransferSchema,
} from '@travel/application/dto/SavingsGoal';
import { ensureGoalWritable } from '@travel/application/service/SavingsGoalAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripSavingsSourceKind, TripSavingsTransferReason } from '@travel/domain/enum';
import { ITripRepository, ITripSavingsGoalRepository } from '@travel/domain/repository';

// Spec 161 FR 15: links the monthly transfer series; its destination must be one of the account sources.
export class SetTripSavingsTransferUseCase implements UseCaseWithParams<
  { recurrenceId: string } & SetTripSavingsTransferInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSavingsGoalRepository') private readonly goals: ITripSavingsGoalRepository,
  ) {}

  async execute(params: { recurrenceId: string } & SetTripSavingsTransferInput): Promise<void> {
    const input = validate(SetTripSavingsTransferSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureGoalWritable(input.accessibleOwners, trip);

    const goal = await this.goals.findByTripId(trip.id);

    if (!goal) {
      throw new NotFoundException();
    }

    const reason = this.refusalOf(input.series, goal.sources);

    if (reason) {
      throw new UnprocessableEntityException({
        code: 'SAVINGS_TRANSFER_INVALID',
        message: 'This transfer cannot be the monthly transfer',
        reason,
        statusCode: 422,
      });
    }

    await this.goals.setTransfer(trip.id, params.recurrenceId);
  }

  private refusalOf(
    series: SetTripSavingsTransferInput['series'],
    sources: { accountId: null | string; kind: TripSavingsSourceKind }[],
  ): null | TripSavingsTransferReason {
    if (!series?.isTransfer) {
      return TripSavingsTransferReason.NOT_TRANSFER;
    }
    if (series.ended) {
      return TripSavingsTransferReason.ENDED;
    }

    return sources.some(
      (source) =>
        source.kind === TripSavingsSourceKind.ACCOUNT && source.accountId === series.toAccountId,
    )
      ? null
      : TripSavingsTransferReason.DESTINATION_NOT_SOURCE;
  }
}
