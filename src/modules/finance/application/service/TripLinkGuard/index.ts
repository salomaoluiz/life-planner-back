import { UnprocessableEntityException } from '@nestjs/common';

import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { TripLinkRefusal } from '@finance/domain/entity/TripLink';
import { isOwnerLinkable, TripLinkTarget } from '@finance/domain/service/TripLinkRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface TripRefInput {
  id: string;
  owner: OwnerType;
  ownerId: string;
}

// Spec 144 rule 8: a create that names a trip checks the section 4 owner rules for the owner(s) the new row gets and
// the archived family. The API already checked that the trip is readable. Returns the id to store (undefined = none).
export function resolveTripLink(
  trip: TripRefInput | undefined,
  accessibleOwners: OwnerAccess[],
  rowOwners: TripLinkTarget[],
): string | undefined {
  if (!trip) {
    return undefined;
  }

  ensureOwnerWritable(accessibleOwners, trip);

  const actor = accessibleOwners.find((access) => access.owner === OwnerType.USER);
  const allowed =
    actor !== undefined &&
    rowOwners.every((owner) => isOwnerLinkable(trip, { userId: actor.ownerId }, owner));

  if (!allowed) {
    throw new UnprocessableEntityException({
      code: 'TRIP_LINK_NOT_ALLOWED',
      items: [{ reason: TripLinkRefusal.OWNER_NOT_ALLOWED }],
      message: 'This transaction cannot be linked to this trip',
      statusCode: 422,
    });
  }

  return trip.id;
}
