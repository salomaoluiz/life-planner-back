import { NotFoundException } from '@nestjs/common';

import { assertRoutineWritable, routineRefusal } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineErrorCode } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';

export function goalEntryNotFound(): NotFoundException {
  return new NotFoundException({
    code: RoutineErrorCode.GOAL_ENTRY_NOT_FOUND,
    message: 'Goal entry not found',
    statusCode: 404,
  });
}
// The readable task of a goal read (archived ones included: the history still shows their days).
export async function loadGoalTask(
  marks: Pick<IRoutineMarkRepository, 'findTaskForMark'>,
  accessibleOwners: OwnerAccess[],
  taskId: string,
): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity }> {
  const found = await marks.findTaskForMark(taskId);

  if (!found || !hasOwnerAccess(accessibleOwners, found.routine)) {
    throw new NotFoundException();
  }

  return found;
}
// A goal write: the owner is writable, the routine and the task are active (an archived one is read-only).
export async function loadWritableGoalTask(
  marks: Pick<IRoutineMarkRepository, 'findTaskForMark'>,
  accessibleOwners: OwnerAccess[],
  taskId: string,
): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity }> {
  const found = await loadGoalTask(marks, accessibleOwners, taskId);

  assertRoutineWritable(found.routine, accessibleOwners);

  if (found.task.archivedAt !== null) {
    throw routineRefusal(RoutineErrorCode.ROUTINE_ARCHIVED, 'The task is archived');
  }

  return found;
}
