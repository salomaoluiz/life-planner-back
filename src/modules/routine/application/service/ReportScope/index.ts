import { NotFoundException } from '@nestjs/common';

import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { hashToken } from '@shared/infra/token';

export const REPORT_OWNER_ALL = 'ALL';
export const REPORT_OWNER_PERSONAL = 'PERSONAL';
export const DELETED_FORMER_KEY = 'fm-deleted';

export interface ReportScope {
  familyIds: string[];
  owners: OwnerAccess[];
  personal: boolean;
}

// Spec 183 decision 8: `ALL` is the personal owner plus the active families; `PERSONAL` and the viewer id are the personal owner;
// a family id must be one the viewer reads and that is not archived. Anything else is a 404.
export function resolveScope(input: {
  accessibleOwners: OwnerAccess[];
  ownerId: string;
  userId: string;
}): ReportScope {
  const { accessibleOwners, ownerId, userId } = input;
  const personal: OwnerAccess = accessibleOwners.find(
    (access) => access.owner === OwnerType.USER && access.ownerId === userId,
  ) ?? { owner: OwnerType.USER, ownerId: userId };
  const families = accessibleOwners.filter((access) => access.owner === OwnerType.FAMILY);

  if (ownerId === REPORT_OWNER_ALL) {
    return scopeOf([personal, ...families.filter((family) => !family.archived)]);
  }

  if (ownerId === REPORT_OWNER_PERSONAL || ownerId === userId) {
    return scopeOf([personal]);
  }

  const family = families.find((access) => access.ownerId === ownerId);

  if (!family || family.archived) {
    throw new NotFoundException();
  }

  return scopeOf([family]);
}

function scopeOf(owners: OwnerAccess[]): ReportScope {
  return {
    familyIds: owners
      .filter((owner) => owner.owner === OwnerType.FAMILY)
      .map((owner) => owner.ownerId),
    owners,
    personal: owners.some((owner) => owner.owner === OwnerType.USER),
  };
}
// Spec 183 decision 3: a stable key of a user who left the family (never reversible to the id); deleted accounts share one key.
export function formerKeyOf(userId: null | string): string {
  if (userId === null) {
    return DELETED_FORMER_KEY;
  }

  return `fm-${hashToken(userId).slice(0, 10)}`;
}
