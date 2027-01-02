import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { attachFloating } from '@routine/application/service/FloatingTasks';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { openDateOf } from '@routine/domain/service/RoutineSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 190: what every comment use case knows about the occurrence (task + due date): the task with its floating state, the
// mark of the date (the comment is commentable by construction when it exists) and who owns it.
export interface CommentContext {
  floatingOpenDate: null | string;
  mark: null | RoutineTaskMarkEntity;
  // The mark's turn, else the swap override, else the rotation turn / single assignee (spec 177); null = nobody.
  occurrenceOwnerId: null | string;
  routine: RoutineEntity;
  task: RoutineTaskEntity;
}

// 404 for a task that does not exist, 403 for a routine the caller does not read (spec 190 API contract).
export async function loadCommentContext(
  deps: { marks: IRoutineMarkRepository; swaps: IRoutineSwapRepository },
  accessibleOwners: OwnerAccess[],
  input: { dueDate: string; taskId: string },
): Promise<CommentContext> {
  const found = await loadCommentTask(deps.marks, accessibleOwners, input.taskId);
  const floating = found.task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;
  const marks = await deps.marks.findTaskMarks({
    floating,
    from: input.dueDate,
    once: found.task.frequency.kind === RoutineFrequencyKind.ONCE,
    taskId: input.taskId,
    to: input.dueDate,
  });
  const task = attachFloating([found.task], marks)[0];
  const mark = marks.find((row) => row.dueDate === input.dueDate) ?? null;
  const overrides = mark?.turnUserId
    ? []
    : await deps.swaps.findOverridesForTask(input.taskId, input.dueDate, input.dueDate);
  const occurrenceOwnerId =
    mark?.turnUserId ??
    ownerOn(
      task,
      task.rotation,
      new Map(overrides.map((row) => [ownerKey(row.taskId, row.dueDate), row])),
      input.dueDate,
    );

  return {
    floatingOpenDate: floating ? openDateOf(task) : null,
    mark,
    occurrenceOwnerId,
    routine: found.routine,
    task,
  };
}
export async function loadCommentTask(
  marks: IRoutineMarkRepository,
  accessibleOwners: OwnerAccess[],
  taskId: string,
): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity }> {
  const found = await marks.findTaskForMark(taskId);

  if (!found) {
    throw new NotFoundException({
      code: 'TASK_NOT_FOUND',
      message: 'Task not found',
      statusCode: 404,
    });
  }

  if (!hasOwnerAccess(accessibleOwners, found.routine)) {
    throw new ForbiddenException();
  }

  return found;
}

// Spec 190: the accepted members of the family of a FAMILY routine (for the mention rules and the recipients) and the names of the
// `@{id}` tokens of a text (only read when it has tokens).
export async function loadCommentPeople(
  input: {
    loadMemberIds: (familyId: string) => Promise<string[]>;
    loadNames: (ids: string[]) => Promise<Record<string, null | string>>;
  },
  routine: RoutineEntity,
  tokens: string[],
): Promise<{ acceptedMemberIds: string[]; names: Record<string, null | string> }> {
  return {
    acceptedMemberIds:
      routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [],
    names: tokens.length > 0 ? await input.loadNames(tokens) : {},
  };
}
