import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetTripCurrencyInput, GetTripCurrencySchema } from '@travel/application/dto/TripCurrency';
import { ensureCurrencyWritable } from '@travel/application/service/CurrencyAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

// Spec 162 FR 18: deleting the plan deletes the alert; `deleted` is false when there was none.
export class DeleteTripCurrencyPlanUseCase implements UseCaseWithParams<
  GetTripCurrencyInput,
  { deleted: boolean; trip: TripEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: GetTripCurrencyInput): Promise<{ deleted: boolean; trip: TripEntity }> {
    const input = validate(GetTripCurrencySchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );

    ensureCurrencyWritable(input.accessibleOwners, trip);

    return { deleted: await this.currency.deletePlan(trip.id), trip };
  }
}
