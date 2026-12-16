import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { ITripCurrencyRepository } from '@travel/domain/repository';

// Spec 162 FR 15: the stored marks of a trip the caller already authorized (the valuation of the other trip reads).
export class FindTripWalletMarksUseCase implements UseCaseWithParams<
  { tripId: string },
  TripWalletEntity[]
> {
  constructor(
    @Inject('ITripCurrencyRepository') private readonly currency: ITripCurrencyRepository,
  ) {}

  async execute(params: { tripId: string }): Promise<TripWalletEntity[]> {
    return this.currency.findWallets(params.tripId);
  }
}
