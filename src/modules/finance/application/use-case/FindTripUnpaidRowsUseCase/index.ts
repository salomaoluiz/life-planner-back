import { Inject } from '@nestjs/common';

import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { UnpaidTripRow } from '@finance/domain/entity/TripClosing';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface FindTripUnpaidRowsParams {
  accessibleOwners: OwnerAccess[];
  today: string;
  tripId: string;
}

// Spec 163 FR 16.5: the trip account rows still unpaid and dated on or before today, only the ones the user reads.
export class FindTripUnpaidRowsUseCase implements UseCaseWithParams<
  FindTripUnpaidRowsParams,
  UnpaidTripRow[]
> {
  constructor(
    @Inject('IFinanceTripClosingRepository')
    private readonly closingRepository: IFinanceTripClosingRepository,
  ) {}

  async execute(params: FindTripUnpaidRowsParams): Promise<UnpaidTripRow[]> {
    const rows = await this.closingRepository.findUnpaidRows(params.tripId, params.today);

    return rows
      .filter((row) =>
        params.accessibleOwners.some(
          (owner) => owner.owner === row.owner && owner.ownerId === row.ownerId,
        ),
      )
      .map(({ date, description, id, value }) => ({ date, description, id, value }));
  }
}
