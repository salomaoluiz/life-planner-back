import { Inject } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { buildEstimatedGroups, EstimatedGroups } from '@finance/domain/service/EstimatedGroups';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripEstimatedGroupsParams {
  accessibleOwners: OwnerAccess[];
  today: string;
  tripId: string;
  userId: string;
}
export interface TripEstimatedGroups extends EstimatedGroups {
  // Estimated rows of every owner: the trip is closed only when nobody has estimates left (FR 20).
  anyCount: number;
}

// Spec 163 FR 4: ONE read of the estimated rows of the trip; the caller authorized the trip.
export class GetTripEstimatedGroupsUseCase implements UseCaseWithParams<
  GetTripEstimatedGroupsParams,
  TripEstimatedGroups
> {
  constructor(
    @Inject('IFinanceTripClosingRepository')
    private readonly closingRepository: IFinanceTripClosingRepository,
  ) {}

  async execute(params: GetTripEstimatedGroupsParams): Promise<TripEstimatedGroups> {
    const rows = await this.closingRepository.findEstimatedRows(params.tripId);

    return {
      ...buildEstimatedGroups(rows, params.accessibleOwners, params.userId, params.today),
      anyCount: rows.length,
    };
  }
}
