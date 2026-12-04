import { Inject } from '@nestjs/common';

import { IFinanceTripRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 144 section 4 (P10): a member who leaves or is removed keeps no personal row in the family's trips.
export class UnlinkUserRowsFromFamilyTripsUseCase implements UseCaseWithParams<
  { familyId: string; userId: string },
  number
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: { familyId: string; userId: string }): Promise<number> {
    return this.tripRepository.unlinkUserFromFamilyTrips(params.userId, params.familyId);
  }
}
