import { Inject } from '@nestjs/common';

import { FindBookingLinkCandidatesInput } from '@finance/application/dto/TripLink';
import { FindTripLinkCandidatesUseCase } from '@finance/application/use-case/FindTripLinkCandidatesUseCase';
import { TripGroupType, TripLinkCandidate } from '@finance/domain/entity/TripLink';
import { IFinanceTripRepository } from '@finance/domain/repository';
import { groupOfRow, signedBookingValue } from '@finance/domain/service/BookingLinkRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface BookingLinkCandidate extends TripLinkCandidate {
  inTrip: boolean;
}
export interface FindBookingLinkCandidatesResult {
  items: BookingLinkCandidate[];
  nextCursor: null | string;
}

// Spec 151 FR 16: the trip groups that have no booking come first (first page only, label "In the trip"), then the 144
// candidates (groups with no trip). Transfer groups never appear.
export class FindBookingLinkCandidatesUseCase implements UseCaseWithParams<
  FindBookingLinkCandidatesInput,
  FindBookingLinkCandidatesResult
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
    private readonly findTripLinkCandidates: FindTripLinkCandidatesUseCase,
  ) {}

  async execute(params: FindBookingLinkCandidatesInput): Promise<FindBookingLinkCandidatesResult> {
    const candidates = await this.findTripLinkCandidates.execute(params);
    const items: BookingLinkCandidate[] = candidates.items
      .filter((item) => item.groupType !== TripGroupType.TRANSFER)
      .map((item) => ({ ...item, inTrip: false }));

    if (params.cursor) {
      return { items, nextCursor: candidates.nextCursor };
    }

    const groups = new Map<string, BookingLinkCandidate>();
    const needle = params.q?.trim().toLowerCase();

    for (const row of await this.tripRepository.findRows(params.trip.id)) {
      const ref = groupOfRow(row);
      const key = `${ref.groupType}:${ref.groupId}`;
      const known = groups.get(key);

      if (row.bookingId !== null || row.transferId) {
        continue;
      }
      if (known) {
        known.value += signedBookingValue(row);
        continue;
      }
      groups.set(key, {
        currency: row.currency,
        date: row.date,
        description: row.splitDescription ?? row.description,
        ...ref,
        ...(row.installmentCount ? { installmentCount: row.installmentCount } : {}),
        inTrip: true,
        owner: row.owner,
        ownerId: row.ownerId,
        ...(row.projected ? { projected: true } : {}),
        ...((row.accountName ?? row.cardTitle)
          ? { sourceName: row.accountName ?? row.cardTitle ?? '' }
          : {}),
        value: signedBookingValue(row),
      });
    }

    const inTrip = [...groups.values()].filter(
      (group) => !needle || group.description.toLowerCase().includes(needle),
    );

    return { items: [...inTrip, ...items], nextCursor: candidates.nextCursor };
  }
}
