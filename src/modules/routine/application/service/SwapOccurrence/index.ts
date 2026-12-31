import { NotFoundException } from '@nestjs/common';

import { attachFloating } from '@routine/application/service/FloatingTasks';
import { hasOwnerAccess, OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineScheduleMode,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, SwapTx } from '@routine/domain/repository';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { computedOwnerOn, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { isDueOn, openDateOf } from '@routine/domain/service/RoutineSchedule';
import { assertRequestable } from '@routine/domain/service/SwapRules';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Everything a swap rule needs to know about one occurrence, read under the task lock (spec 177 FR 2, 12, 15).
export interface OccurrenceFacts {
  due: boolean;
  dueDate: string;
  mark: null | RoutineTaskMarkEntity;
  override: null | RoutineTurnOverride;
  owner: null | string;
  routine: RoutineEntity;
  state: OccurrenceStateValue;
  task: RoutineTaskEntity;
}

export function rotationOf(task: RoutineTaskEntity): null | RoutineRotation {
  return task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
}
// The task and its routine when the caller can read them; the task of another family or user is a 404.
export async function loadReadable(
  marks: IRoutineMarkRepository,
  accessibleOwners: OwnerAccess[],
  taskId: string,
): Promise<{ routine: RoutineEntity; task: RoutineTaskEntity }> {
  const found = await marks.findTaskForMark(taskId);

  if (!found || !hasOwnerAccess(accessibleOwners, found.routine)) {
    throw new NotFoundException();
  }

  return found;
}
// Re-reads one occurrence inside the lock: the task, its routine, the mark and the override of that date.
export async function readFacts(
  marks: IRoutineMarkRepository,
  tx: SwapTx,
  input: { clock: LocalClock; dueDate: string; taskId: string },
): Promise<null | OccurrenceFacts> {
  const found = await marks.findTaskForMark(input.taskId);

  if (!found) {
    return null;
  }

  const { routine, task } = found;
  // Spec 185: a task counting from the last time done changes hands only on its open occurrence, read from its latest mark.
  const scheduled =
    task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE
      ? attachFloating(
          [task],
          await marks.findMarks({
            floatingTaskIds: [task.id],
            from: input.dueDate,
            onceTaskIds: [],
            taskIds: [task.id],
            to: input.dueDate,
          }),
        )[0]
      : task;
  const mark = await tx.markState(task.id, input.dueDate);
  const override = await tx.findOverride(task.id, input.dueDate);
  const overrides = new Map<string, RoutineTurnOverride>(
    override ? [[ownerKey(task.id, input.dueDate), override]] : [],
  );
  const owner = mark?.turnUserId ?? ownerOn(scheduled, rotationOf(task), overrides, input.dueDate);

  return {
    due: scheduled.floating
      ? openDateOf(scheduled) === input.dueDate
      : isDueOn(task, input.dueDate),
    dueDate: input.dueDate,
    mark,
    override,
    owner,
    routine,
    state: occurrenceState({
      clock: input.clock,
      dueDate: input.dueDate,
      mark,
      task: scheduled,
    }),
    // Spec 185: the attached task, so `writeOwner` compares against the owner of the open date of a floating task.
    task: scheduled,
  };
}
// Runs `assertRequestable` for `requesterId` against facts read under the lock.
export function assertFactsRequestable(
  facts: OccurrenceFacts,
  input: { openRequestOnOccurrence: boolean; requesterId: string; today: string },
): void {
  assertRequestable({
    dueDate: facts.dueDate,
    marked: facts.mark !== null,
    openRequestOnOccurrence: input.openRequestOnOccurrence,
    owner: facts.owner,
    requesterId: input.requesterId,
    rotation: rotationOf(facts.task),
    routineIsFamily: facts.routine.owner === OwnerType.FAMILY,
    state: facts.state,
    task: facts.task,
    today: input.today,
  });
}
// Spec 177 FR 12: a rule that stopped holding between the request and its answer is a stale request (409), not a 422.
export function stale<T>(work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof RoutineError && error.code === RoutineErrorCode.SWAP_NOT_ALLOWED) {
      throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_STALE, 'The occurrence changed');
    }

    throw error;
  }
}
// Spec 177 FR 4: writes the override of one date; a new owner equal to the computed one deletes the row instead.
export async function writeOwner(
  tx: SwapTx,
  input: {
    changedAt: Date;
    changedById: string;
    dueDate: string;
    newOwner: string;
    previousOwner: null | string;
    reason: null | string;
    requestId: null | string;
    source: RoutineTurnOverrideSource;
    task: RoutineTaskEntity;
  },
): Promise<null | RoutineTurnOverride> {
  const { dueDate, newOwner, task } = input;

  if (newOwner === computedOwnerOn(task, rotationOf(task), dueDate)) {
    await tx.deleteOverride(task.id, dueDate);

    return null;
  }

  return tx.upsertOverride({
    changedAt: input.changedAt,
    changedById: input.changedById,
    dueDate,
    previousUserId: input.previousOwner,
    reason: input.reason,
    requestId: input.requestId,
    source: input.source,
    taskId: task.id,
    userId: newOwner,
  });
}
