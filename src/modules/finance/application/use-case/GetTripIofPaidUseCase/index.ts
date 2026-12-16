import { Inject } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface GetTripIofPaidParams {
  accessibleOwners: OwnerAccess[];
  tripId: string;
}

// Spec 163 FR 18: Σ `iof_amount` (BRL cents) of the trip rows the user reads.
export class GetTripIofPaidUseCase implements UseCaseWithParams<GetTripIofPaidParams, number> {
  constructor(
    @Inject('IFinanceTripClosingRepository')
    private readonly closingRepository: IFinanceTripClosingRepository,
  ) {}

  async execute(params: GetTripIofPaidParams): Promise<number> {
    return this.closingRepository.sumIof(
      params.tripId,
      params.accessibleOwners.map(({ owner, ownerId }) => ({ owner, ownerId })),
    );
  }
}
