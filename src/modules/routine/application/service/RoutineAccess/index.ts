import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineRepository } from '@routine/domain/repository';
import { ARCHIVED_FAMILY_MESSAGE } from '@shared/domain/error/FamilyArchived';

// Spec 176-177: a stale write (spec 184: and a template name that exists) (the assignees, a swap request that changed) is a 409, every other rule is a 422.
const CONFLICT_CODES: RoutineErrorCode[] = [
  RoutineErrorCode.REDEMPTION_NOT_OPEN,
  RoutineErrorCode.REWARD_NAME_TAKEN,
  RoutineErrorCode.ROOM_NAME_TAKEN,
  RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
  RoutineErrorCode.SWAP_REQUEST_NOT_OPEN,
  RoutineErrorCode.SWAP_REQUEST_STALE,
  RoutineErrorCode.TASK_ASSIGNEES_CHANGED,
];

export function routineRefusal(
  code: string,
  message: string,
  details?: Record<string, number | string>,
): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code,
    ...(details ? { details } : {}),
    message,
    statusCode: 422,
  });
}

// The domain throws `RoutineError`; the HTTP answer is a 422 with its code.
export function isOwnerArchived(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): boolean {
  return accessibleOwners.some(
    (access) =>
      access.owner === target.owner && access.ownerId === target.ownerId && access.archived,
  );
}
export async function withRoutineErrors<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof RoutineError) {
      // Spec 176: a stale write is a 409, every other rule is a 422.
      // Spec 189: answering your own reward request is a 403.
      // Spec 190: editing or deleting a comment of someone else is a 403.
      if (
        error.code === RoutineErrorCode.NOT_ALLOWED_OWN_REQUEST ||
        error.code === RoutineErrorCode.NOT_COMMENT_AUTHOR
      ) {
        throw new ForbiddenException({
          code: error.code,
          message: error.message,
          statusCode: 403,
        });
      }

      if (CONFLICT_CODES.includes(error.code)) {
        throw new ConflictException({
          code: error.code,
          ...(error.details ? { details: error.details } : {}),
          message: error.message,
          statusCode: 409,
        });
      }

      throw routineRefusal(error.code, error.message, error.details);
    }

    throw error;
  }
}

// Spec 042 FR 9: a write on an archived family is refused (422).
export function ensureOwnerWritable(
  accessibleOwners: OwnerAccess[],
  target: Pick<OwnerAccess, 'owner' | 'ownerId'>,
): void {
  if (isOwnerArchived(accessibleOwners, target)) {
    throw new UnprocessableEntityException(ARCHIVED_FAMILY_MESSAGE);
  }
}

// 404 for a routine the caller cannot read (never confirm other owners' ids).
export async function loadReadableRoutine(
  routines: IRoutineRepository,
  accessibleOwners: OwnerAccess[],
  id: string,
): Promise<RoutineEntity> {
  const routine = await routines.findRoutineById(id);

  if (!routine || !hasOwnerAccess(accessibleOwners, routine)) {
    throw new NotFoundException();
  }

  return routine;
}
export async function loadReadableTask(
  routines: IRoutineRepository,
  accessibleOwners: OwnerAccess[],
  taskId: string,
): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity }> {
  const task = await routines.findTaskById(taskId);

  if (!task) {
    throw new NotFoundException();
  }

  // The routine decides who may read the task.
  return { routine: await loadReadableRoutine(routines, accessibleOwners, task.routineId), task };
}

// The owner must be writable AND the routine active (FR 16).
export function assertRoutineWritable(
  routine: RoutineEntity,
  accessibleOwners: OwnerAccess[],
): void {
  ensureOwnerWritable(accessibleOwners, routine);

  if (routine.archivedAt !== null) {
    throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The routine is archived');
  }
}

// FR 1: only a client-sent icon is checked (the default is a constant).
export function assertIcon(icon: string | undefined, catalog: string[] | undefined): void {
  if (icon !== undefined && !(catalog ?? []).includes(icon)) {
    throw routineRefusal(RoutineErrorCode.ICON_NOT_FOUND, 'The icon is not in the catalog');
  }
}
