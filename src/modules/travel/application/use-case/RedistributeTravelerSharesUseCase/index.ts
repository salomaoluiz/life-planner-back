import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { loadReadableTrip } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';
import { dissolveSmallGroups } from '@travel/domain/service/SplitGroups';

export type RedistributeResult =
  | { conflicts: TravelerUsageConflict[]; redistributed: false }
  | { deletedGuestExpenses: number; redistributed: true };
export interface RedistributeTravelerSharesInput {
  accessibleOwners: OwnerAccess[];
  // True once the user confirmed the dialog (`redistributeShares: true`).
  confirm: boolean;
  travelerIds: string[];
  tripId: string;
}
export interface TravelerUsageConflict {
  id: string;
  name: string;
  paidCount: number;
  shareCount: number;
}

// Spec 159 FR 27: removing travelers who are in a share or paid a guest expense answers 409 until the user confirms;
// confirmed, their parts leave every share, the guest expenses they paid go and the groups left with one are dissolved.
export class RedistributeTravelerSharesUseCase implements UseCaseWithParams<
  RedistributeTravelerSharesInput,
  RedistributeResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: RedistributeTravelerSharesInput): Promise<RedistributeResult> {
    const trip = await loadReadableTrip(this.trips, params.accessibleOwners, params.tripId);
    const usage = (await this.split.findUsage(params.tripId, params.travelerIds)).filter(
      (item) => item.shareCount > 0 || item.paidCount > 0,
    );

    if (usage.length === 0) {
      return { deletedGuestExpenses: 0, redistributed: true };
    }
    if (!params.confirm) {
      const names = new Map(trip.travelers.map((traveler) => [traveler.id, traveler.name]));

      return {
        conflicts: usage.map((item) => ({
          id: item.travelerId,
          name: names.get(item.travelerId) ?? '',
          paidCount: item.paidCount,
          shareCount: item.shareCount,
        })),
        redistributed: false,
      };
    }

    const { deletedGuestExpenses } = await this.split.redistribute(
      params.tripId,
      params.travelerIds,
    );
    const groups = await this.split.findGroups(params.tripId);
    const kept = dissolveSmallGroups(groups, params.travelerIds);

    if (kept.length !== groups.length) {
      await this.split.replaceGroups(
        params.tripId,
        kept.map((group) => ({
          id: group.id,
          name: groups.find((item) => item.id === group.id)?.name ?? '',
          travelerIds: group.travelerIds,
        })),
      );
    }

    return { deletedGuestExpenses, redistributed: true };
  }
}
