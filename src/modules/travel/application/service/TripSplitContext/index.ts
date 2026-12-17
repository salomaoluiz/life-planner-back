import { UnprocessableEntityException } from '@nestjs/common';

import { loadWritableTrip } from '@travel/application/service/ChecklistAccess';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { StoredSplitGroup, TripSplitSettingsEntity } from '@travel/domain/entity/TripSplitEntity';
import { TripShareDefaultRule } from '@travel/domain/enum';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';
import { buildGroups, isSplitAvailable, SplitGroup } from '@travel/domain/service/SplitGroups';

export interface SplitContext {
  available: boolean;
  groups: SplitGroup[];
  // Position of every traveler (the rounding and the display follow it).
  positions: Map<string, number>;
  settings: TripSplitSettingsEntity;
  stored: StoredSplitGroup[];
  travelerIds: string[];
  trip: TripEntity;
}

const DEFAULT_SETTINGS: TripSplitSettingsEntity = {
  defaultRule: TripShareDefaultRule.EQUAL_ALL,
  enabled: false,
};

export function notAvailable(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'SPLIT_NOT_AVAILABLE',
    message: 'This trip has no travelers outside the household',
    statusCode: 422,
  });
}

// Spec 159 FR 1 to 3: the groups of the trip, built from its travelers and the stored guest groups.
export async function buildContext(
  split: ITripSplitRepository,
  trip: TripEntity,
): Promise<SplitContext> {
  const [settings, stored] = await Promise.all([
    split.findSettings(trip.id),
    split.findGroups(trip.id),
  ]);
  const groupOfTraveler = new Map<string, string>();

  for (const group of stored) {
    group.travelerIds.forEach((id) => groupOfTraveler.set(id, group.id));
  }

  const groups = buildGroups(
    trip.travelers.map((traveler, position) => ({
      id: traveler.id,
      kind: traveler.kind,
      position,
      splitGroupId: groupOfTraveler.get(traveler.id) ?? null,
    })),
    stored,
  );

  return {
    available: isSplitAvailable(groups),
    groups,
    positions: new Map(trip.travelers.map((traveler, position) => [traveler.id, position])),
    settings: settings ?? DEFAULT_SETTINGS,
    stored,
    travelerIds: trip.travelers.map((traveler) => traveler.id),
    trip,
  };
}
export async function loadSplitContext(
  trips: ITripRepository,
  split: ITripSplitRepository,
  accessibleOwners: OwnerAccess[],
  tripId: string,
): Promise<SplitContext> {
  return buildContext(
    split,
    requirePlanned(await loadReadableTrip(trips, accessibleOwners, tripId)),
  );
}
// Writes: the owner is writable, the trip is not CANCELLED and the split is available (FR 3, section 4).
export async function loadWritableSplitContext(
  trips: ITripRepository,
  split: ITripSplitRepository,
  accessibleOwners: OwnerAccess[],
  tripId: string,
): Promise<SplitContext> {
  const trip = await loadWritableTrip(trips, accessibleOwners, tripId);
  const context = await buildContext(split, trip);

  if (!context.available) {
    throw notAvailable();
  }

  return context;
}
