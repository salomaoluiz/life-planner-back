import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { ARCHIVED_FAMILY_MESSAGE } from '@shared/domain/error/FamilyArchived';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  isPlannedTrip,
  PlannedTrip,
  TripEntity,
  TripIdeaView,
  TripView,
} from '@travel/domain/entity/TripEntity';
import { TripStatus } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { isClosingAvailable } from '@travel/domain/service/TripClosing';
import { tripEstimate } from '@travel/domain/service/TripIdeaEstimate';
import { tripDurationDays } from '@travel/domain/service/TripRules';
import { suggestTripStatus } from '@travel/domain/service/TripStatusSuggestion';

export function tripRefusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}

// Spec 164 FR 22: every dated route refuses an idea with 422 TRIP_IS_IDEA.
export function requirePlanned(trip: TripEntity): PlannedTrip {
  if (!isPlannedTrip(trip)) {
    throw tripRefusal('TRIP_IS_IDEA', 'This trip is an idea and has no dates yet');
  }

  return trip;
}

// 404 for a trip the caller cannot read (never confirm other owners' ids).
export function isArchived(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): boolean {
  return accessibleOwners.some(
    (access) =>
      access.owner === target.owner && access.ownerId === target.ownerId && access.archived,
  );
}
export async function loadReadableTrip(
  trips: ITripRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<TripEntity> {
  const trip = await trips.findById(id);

  if (!trip || !hasOwnerAccess(accessibleOwners, trip)) {
    throw new NotFoundException();
  }

  return trip;
}

// Spec 042 FR 9: a write on an archived family is refused (422).
export function ensureOwnerWritable(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): void {
  if (isArchived(accessibleOwners, target)) {
    throw new UnprocessableEntityException(ARCHIVED_FAMILY_MESSAGE);
  }
}

function estimateDurationOf(trip: TripEntity): null | number {
  if (trip.status === TripStatus.IDEA) {
    return trip.durationDays;
  }
  if (isPlannedTrip(trip)) {
    return tripDurationDays(trip.startDate, trip.endDate) + 1;
  }

  return null;
}

// FR 7, spec 164 FR 6, 16: an archived family never carries a suggestion and is read only; the estimate is derived
// for every status, and the idea block exists only for IDEA.
export function toTripView(
  trip: TripEntity,
  accessibleOwners: OwnerAccess[],
  today: string,
  placeCount = 0,
): TripView {
  const readOnly = isArchived(accessibleOwners, trip);
  const suggestedStatus = readOnly ? undefined : suggestTripStatus({ ...trip, today });

  const closingAvailable = isClosingAvailable({ ...trip, today });
  const estimate = tripEstimate({
    amount: trip.estimateAmount,
    durationDays: estimateDurationOf(trip),
    mode: trip.estimateMode,
    travelerCount: trip.travelers.length,
  });
  const idea: TripIdeaView | undefined =
    trip.status === TripStatus.IDEA
      ? {
          durationDays: trip.durationDays,
          placeCount,
          whenMonth: trip.whenMonth,
          whenYear: trip.whenYear,
        }
      : undefined;

  return {
    ...trip,
    closingAvailable,
    estimate,
    ...(idea ? { idea } : {}),
    readOnly,
    ...(suggestedStatus ? { suggestedStatus } : {}),
  };
}
