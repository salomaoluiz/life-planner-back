import { ForbiddenException, Inject, NotFoundException } from '@nestjs/common';

import { UnlinkRowsFromBookingInput } from '@finance/application/dto/TripLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { canUnlinkRow } from '@finance/domain/service/TripLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 151 FR 13 and section 4: a group leaves its booking (the trip link stays); family rows any member can unlink,
// a personal row only its owner (403).
export class UnlinkRowsFromBookingUseCase implements UseCaseWithParams<
  UnlinkRowsFromBookingInput,
  void
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: UnlinkRowsFromBookingInput): Promise<void> {
    ensureOwnerWritable(params.accessibleOwners, params.trip);

    const [group] = await this.tripRepository.findGroups([
      { groupId: params.groupId, groupType: params.groupType },
    ]);

    if (!group || group.bookingId !== params.bookingId) {
      throw new NotFoundException();
    }
    if (!canUnlinkRow({ userId: params.actorUserId }, group)) {
      throw new ForbiddenException('Only the owner of a personal transaction can remove it');
    }

    await this.tripRepository.unlinkBookingGroup(params.bookingId, {
      groupId: params.groupId,
      groupType: params.groupType,
    });
  }
}
