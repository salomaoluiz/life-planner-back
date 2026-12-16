import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { ARCHIVED_FAMILY_MESSAGE } from '@shared/domain/error/FamilyArchived';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity, TripView } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';
import { isClosingAvailable } from '@travel/domain/service/TripClosing';
import { suggestTripStatus } from '@travel/domain/service/TripStatusSuggestion';

export function tripRefusal(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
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

// FR 7: an archived family never carries a suggestion and is read only.
export function toTripView(
  trip: TripEntity,
  accessibleOwners: OwnerAccess[],
  today: string,
): TripView {
  const readOnly = isArchived(accessibleOwners, trip);
  const suggestedStatus = readOnly ? undefined : suggestTripStatus({ ...trip, today });

  const closingAvailable = isClosingAvailable({ ...trip, today });

  return suggestedStatus
    ? { ...trip, closingAvailable, readOnly, suggestedStatus }
    : { ...trip, closingAvailable, readOnly };
}
