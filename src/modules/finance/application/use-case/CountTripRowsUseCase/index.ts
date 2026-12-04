import { Inject } from '@nestjs/common';

import { IFinanceTripRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 144 rule 15: how many rows stay in Finances when the trip is deleted. The caller authorized the trip.
export class CountTripRowsUseCase implements UseCaseWithParams<{ tripId: string }, number> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: { tripId: string }): Promise<number> {
    return this.tripRepository.countRows(params.tripId);
  }
}
