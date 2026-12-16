import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripCurrencyPlanEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { ITripCurrencyRepository } from '@travel/domain/repository';

// Spec 162 FR 27: the plans of the (at most two) BEFORE trips of the Home in ONE read. The trips were already
// authorized by the Home query.
export class FindTripCurrencyPlansUseCase implements UseCaseWithParams<
  { tripIds: string[] },
  Map<string, TripCurrencyPlanEntity>
> {
  constructor(
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: { tripIds: string[] }): Promise<Map<string, TripCurrencyPlanEntity>> {
    const found = await this.currency.findPlansByTrips(params.tripIds);

    return new Map(found.map((plan) => [plan.tripId, plan]));
  }
}
