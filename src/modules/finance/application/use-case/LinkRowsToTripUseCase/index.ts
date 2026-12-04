import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { LinkRowsToTripInput } from '@finance/application/dto/TripLink';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { TripGroupRef } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { linkRefusal } from '@finance/domain/service/TripLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface LinkRowsToTripResult {
  linked: number;
}

// Spec 144 rules 2, 5 and 13: every group is checked, then all of them are linked in ONE transaction (rows of the
// group included); one refused group refuses the whole request.
export class LinkRowsToTripUseCase implements UseCaseWithParams<
  LinkRowsToTripInput,
  LinkRowsToTripResult
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: LinkRowsToTripInput): Promise<LinkRowsToTripResult> {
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
      const reason = linkRefusal(params.trip, actor, group);

      return reason ? [{ groupId: group.groupId, reason }] : [];
    });

    if (refused.length > 0) {
      throw new UnprocessableEntityException({
        code: 'TRIP_LINK_NOT_ALLOWED',
        items: refused,
        message: 'Some transactions cannot be linked to this trip',
        statusCode: 422,
      });
    }

    const linked = await this.tripRepository.linkGroups(params.trip.id, refs);

    if (linked === null) {
      throw new ConflictException({
        code: 'TRIP_LINK_CONFLICT',
        items: refs.map((ref) => ({ groupId: ref.groupId })),
        message: 'A transaction was linked to a trip meanwhile',
        statusCode: 409,
      });
    }

    return { linked };
  }
}
