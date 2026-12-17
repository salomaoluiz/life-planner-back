import { UnprocessableEntityException } from '@nestjs/common';

import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ChecklistState, TripStatus } from '@travel/domain/enum';
import { ITripRepository } from '@travel/domain/repository';
import { computeDue } from '@travel/domain/service/TripChecklistDue';

export interface DueChecklistItem extends TripChecklistItemEntity {
  dueDate: null | string;
  state: ChecklistState;
}

// Spec 155 section 4: whoever can write the trip writes its checklist; an archived family and a CANCELLED trip are
// read only (422). A DONE trip stays editable.
export function canWriteTrip(accessibleOwners: OwnerAccess[], trip: TripEntity): boolean {
  const archived = accessibleOwners.some(
    (access) =>
      access.owner === trip.owner && access.ownerId === trip.ownerId && access.archived === true,
  );

  return !archived && trip.status !== TripStatus.CANCELLED;
}
export function limitRefusal(error: {
  count: number;
  limit: number;
}): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'TRIP_CHECKLIST_LIMIT',
    count: error.count,
    limit: error.limit,
    message: 'A trip holds up to 200 checklist items',
    statusCode: 422,
  });
}
export async function loadWritableTrip(
  trips: ITripRepository,
  accessibleOwners: OwnerAccess[],
  tripId: string,
): Promise<TripEntity> {
  const trip = await loadReadableTrip(trips, accessibleOwners, tripId);

  ensureOwnerWritable(accessibleOwners, trip);
  if (trip.status === TripStatus.CANCELLED) {
    throw tripRefusal('TRIP_CANCELLED_READ_ONLY', 'A cancelled trip is read only');
  }

  return requirePlanned(trip);
}
export function withDue(
  items: TripChecklistItemEntity[],
  trip: Pick<TripEntity, 'startDate'>,
  today: string,
): DueChecklistItem[] {
  return items.map((item) => ({
    ...item,
    ...computeDue({
      daysBefore: item.daysBefore,
      doneAt: item.doneAt,
      startDate: trip.startDate ?? '',
      today,
    }),
  }));
}
