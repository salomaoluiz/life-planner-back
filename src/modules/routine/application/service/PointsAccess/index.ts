import { NotFoundException } from '@nestjs/common';

import { ensureOwnerWritable } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutinePointsSettingsEntity } from '@routine/domain/entity/RoutinePointsSettingsEntity';
import { ROUTINE_REDEMPTION_TEXT_MAX, RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 189 section 7: a family the caller does not belong to is a 404 FAMILY_NOT_FOUND (family ids are never confirmed).
export function assertFamilyReadable(accessibleOwners: OwnerAccess[], familyId: string): void {
  if (!hasOwnerAccess(accessibleOwners, { owner: OwnerType.FAMILY, ownerId: familyId })) {
    throw new NotFoundException({
      code: 'FAMILY_NOT_FOUND',
      message: 'Family not found',
      statusCode: 404,
    });
  }
}
// Spec 042: a write on an archived family is a 422 (the family is readable first).
export function assertFamilyWritable(accessibleOwners: OwnerAccess[], familyId: string): void {
  assertFamilyReadable(accessibleOwners, familyId);
  ensureOwnerWritable(accessibleOwners, { owner: OwnerType.FAMILY, ownerId: familyId });
}
export function isFamilyArchived(accessibleOwners: OwnerAccess[], familyId: string): boolean {
  return accessibleOwners.some(
    (access) =>
      access.owner === OwnerType.FAMILY && access.ownerId === familyId && access.archived === true,
  );
}
// FR 2: reward, request and goal writes (and answers) need the switch on.
export function assertPointsEnabled(settings: RoutinePointsSettingsEntity): void {
  if (!settings.enabled) {
    throw new RoutineError(RoutineErrorCode.POINTS_DISABLED, 'Points are off for this family');
  }
}
// A note or a refuse reason: trimmed, at most 200 characters, a blank one is none.
export function normalizeText(text: null | string | undefined): null | string {
  const value = text?.trim() ?? '';

  if (value.length > ROUTINE_REDEMPTION_TEXT_MAX) {
    throw new RoutineError(RoutineErrorCode.MESSAGE_TOO_LONG, 'The text is at most 200 characters');
  }

  return value === '' ? null : value;
}
