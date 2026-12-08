import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { LinkRowsToBookingInput } from '@finance/application/dto/TripLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { TripGroupRef } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import {
  bookingLinkRefusal,
  groupOfRow,
  MAX_BOOKING_GROUPS,
} from '@finance/domain/service/BookingLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface LinkRowsToBookingResult {
  addedToTrip: number;
  linked: number;
}

// Spec 151 FR 13, 16 and section 7: every group is checked (144 rules plus the booking ones), then all of them are
// linked to the booking in ONE transaction, taking the trip link first when a group has none.
export class LinkRowsToBookingUseCase implements UseCaseWithParams<
  LinkRowsToBookingInput,
  LinkRowsToBookingResult
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: LinkRowsToBookingInput): Promise<LinkRowsToBookingResult> {
    ensureOwnerWritable(params.accessibleOwners, params.trip);

    const unique = new Map<string, TripGroupRef>();

    for (const item of params.items) {
      unique.set(`${item.groupType}:${item.groupId}`, item);
    }

    const refs = [...unique.values()];
    const groups = await this.tripRepository.findGroups(refs);

    if (groups.length !== refs.length) {
      throw new NotFoundException();
    }

    const actor = { userId: params.actorUserId };
    const refused = groups.flatMap((group) => {
      const reason = bookingLinkRefusal(params.trip, actor, group);

      return reason ? [{ groupId: group.groupId, reason }] : [];
    });

    if (refused.length > 0) {
      throw new UnprocessableEntityException({
        code: 'BOOKING_LINK_NOT_ALLOWED',
        items: refused,
        message: 'Some transactions cannot be linked to this booking',
        statusCode: 422,
      });
    }

    const linkedGroups = new Set(
      (await this.tripRepository.findRows(params.trip.id))
        .filter((row) => row.bookingId === params.bookingId)
        .map((row) => `${groupOfRow(row).groupType}:${groupOfRow(row).groupId}`),
    );

    if (linkedGroups.size + refs.length > MAX_BOOKING_GROUPS) {
      throw new UnprocessableEntityException({
        code: 'BOOKING_LINK_LIMIT',
        message: 'A booking holds up to 20 linked groups',
        statusCode: 422,
      });
    }

    const linked = await this.tripRepository.linkGroups(params.trip.id, refs, params.bookingId);

    if (linked === null) {
      throw new ConflictException({
        code: 'BOOKING_LINK_CONFLICT',
        items: refs.map((ref) => ({ groupId: ref.groupId })),
        message: 'A transaction was linked meanwhile',
        statusCode: 409,
      });
    }

    return { addedToTrip: groups.filter((group) => group.tripId === null).length, linked };
  }
}
