import { BadRequestException, ForbiddenException, Inject, NotFoundException } from '@nestjs/common';

import { UnlinkRowsFromTripInput } from '@finance/application/dto/TripLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { TripUnlinkScope } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { canUnlinkRow } from '@finance/domain/service/TripLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 144 rule 14: the row leaves the trip, never Finances. Family rows: any member; a personal row: its owner.
export class UnlinkRowsFromTripUseCase implements UseCaseWithParams<UnlinkRowsFromTripInput, void> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: UnlinkRowsFromTripInput): Promise<void> {
    ensureOwnerWritable(params.accessibleOwners, params.trip);

    const row = await this.tripRepository.findRowById(params.trip.id, params.rowId);

    if (!row) {
      throw new NotFoundException();
    }

    if (!canUnlinkRow({ userId: params.actorUserId }, row)) {
      throw new ForbiddenException();
    }

    const inGroup =
      row.transferId === null &&
      row.splitId === null &&
      (row.installmentPlanId !== null || row.recurrenceId !== null);

    // Rule 14: a row of an installment plan or a series needs the scope; the others leave whole.
    if (inGroup && params.scope === undefined) {
      throw new BadRequestException(
        'scope is required for a row of an installment plan or a series',
      );
    }

    await this.tripRepository.unlinkRow(
      params.trip.id,
      params.rowId,
      params.scope ?? TripUnlinkScope.ALL,
    );
  }
}
