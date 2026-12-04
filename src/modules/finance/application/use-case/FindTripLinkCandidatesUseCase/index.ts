import { BadRequestException, Inject } from '@nestjs/common';

import { FindTripLinkCandidatesInput } from '@finance/application/dto/TripLink';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { isPeriodValid } from '@finance/domain/entity/TransactionFilter';
import { TripLinkCandidate } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { addDays } from '@finance/domain/service/RecurrenceSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const TRIP_CANDIDATES_PAGE_SIZE = 30;
const DEFAULT_LEAD_DAYS = 90;

export interface FindTripLinkCandidatesResult {
  items: TripLinkCandidate[];
  nextCursor: null | string;
}

// Spec 144 rules 11 and 12: the owners the caller may link (section 4), then one keyset page of groups with no trip.
export class FindTripLinkCandidatesUseCase implements UseCaseWithParams<
  FindTripLinkCandidatesInput,
  FindTripLinkCandidatesResult
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
  ) {}

  async execute(params: FindTripLinkCandidatesInput): Promise<FindTripLinkCandidatesResult> {
    const from = params.from ?? addDays(params.trip.startDate, -DEFAULT_LEAD_DAYS);
    const to = params.to ?? params.trip.endDate;

    if (!isPeriodValid(from, to)) {
      throw new BadRequestException('The period must be at most 2 years');
    }

    const owners = linkableOwners(params);

    if (owners.length === 0) {
      return { items: [], nextCursor: null };
    }

    const found = await this.tripRepository.findCandidates({
      cursor: params.cursor,
      from,
      limit: TRIP_CANDIDATES_PAGE_SIZE,
      owners,
      q: params.q,
      to,
    });
    const items = found.slice(0, TRIP_CANDIDATES_PAGE_SIZE);
    const last = items[items.length - 1];

    return {
      items,
      nextCursor:
        found.length > TRIP_CANDIDATES_PAGE_SIZE && last ? `${last.date}|${last.groupId}` : null,
    };
  }
}

function linkableOwners(params: FindTripLinkCandidatesInput): OwnerAccess[] {
  const { actorUserId, source, trip } = params;

  if (trip.owner === OwnerType.USER) {
    return actorUserId === trip.ownerId ? [{ owner: OwnerType.USER, ownerId: trip.ownerId }] : [];
  }

  const family: OwnerAccess = { owner: OwnerType.FAMILY, ownerId: trip.ownerId };
  const personal: OwnerAccess = { owner: OwnerType.USER, ownerId: actorUserId };

  if (source === 'FAMILY') {
    return [family];
  }

  return source === 'PERSONAL' ? [personal] : [family, personal];
}
