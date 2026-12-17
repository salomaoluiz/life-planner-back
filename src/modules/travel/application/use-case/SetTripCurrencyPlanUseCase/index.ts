import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  SetTripCurrencyPlanInput,
  SetTripCurrencyPlanSchema,
} from '@travel/application/dto/TripCurrency';
import {
  ensureCurrencyWritable,
  requireTripCurrency,
} from '@travel/application/service/CurrencyAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripCurrencyPlanEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ITripCurrencyRepository, ITripRepository } from '@travel/domain/repository';

export interface SetTripCurrencyPlanResult {
  created: boolean;
  plan: TripCurrencyPlanEntity;
  trip: TripEntity;
}

// Spec 162 FR 16-18: creates or replaces the plan (amount in minor units, optional alert rate) in the trip currency.
export class SetTripCurrencyPlanUseCase implements UseCaseWithParams<
  SetTripCurrencyPlanInput,
  SetTripCurrencyPlanResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: SetTripCurrencyPlanInput): Promise<SetTripCurrencyPlanResult> {
    const input = validate(SetTripCurrencyPlanSchema, params);
    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, input.id),
    );
    const currency = requireTripCurrency(trip);

    ensureCurrencyWritable(input.accessibleOwners, trip);

    const { created, plan } = await this.currency.savePlan(
      trip.id,
      { alertRate: input.alertRate, currency, target: input.target },
      input.userId,
    );

    return { created, plan, trip };
  }
}
