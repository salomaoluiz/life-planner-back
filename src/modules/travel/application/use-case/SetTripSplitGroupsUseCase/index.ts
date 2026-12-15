import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SplitWriteInput } from '@travel/application/dto/Split';
import { tripRefusal } from '@travel/application/service/TripAccess';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';
import { checkGroups, defaultGroupName } from '@travel/domain/service/SplitGroups';

export interface SetTripSplitGroupsInput extends SplitWriteInput {
  groups: { id?: string; name?: string; travelerIds: string[] }[];
}

// Spec 159 FR 1, 2, 31: replaces the guest groups (only the balance grouping changes, never the shares).
export class SetTripSplitGroupsUseCase implements UseCaseWithParams<SetTripSplitGroupsInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: SetTripSplitGroupsInput): Promise<void> {
    const context = await loadWritableSplitContext(
      this.trips,
      this.split,
      params.accessibleOwners,
      params.tripId,
    );
    const names = new Map(context.trip.travelers.map((traveler) => [traveler.id, traveler.name]));
    const groups = params.groups.map((group) => {
      const typed = group.name?.trim() ?? '';

      return {
        ...group,
        name:
          typed.length > 0
            ? typed
            : defaultGroupName(group.travelerIds.map((id) => names.get(id) ?? '').filter(Boolean)),
      };
    });
    const refusal = checkGroups(
      groups,
      context.trip.travelers.map((traveler, position) => ({
        id: traveler.id,
        kind: traveler.kind,
        position,
        splitGroupId: null,
      })),
    );

    if (refusal) {
      throw tripRefusal(refusal, 'These groups are not valid');
    }

    const known = new Set(context.stored.map((group) => group.id));

    await this.split.replaceGroups(
      params.tripId,
      groups.map((group) => ({
        ...(group.id && known.has(group.id) ? { id: group.id } : {}),
        name: group.name.trim(),
        travelerIds: group.travelerIds,
      })),
    );
  }
}
