import { Inject, NotFoundException } from '@nestjs/common';

import { SetMarkInput, SetMarkSchema } from '@routine/application/dto/Mark';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { DayTask } from '@routine/domain/entity/DayTask';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import {
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import { IRoutineMarkRepository, RoutineMarkWrite } from '@routine/domain/repository';
import { OccurrenceData, rotationFields } from '@routine/domain/service/DayOccurrences';
import { weekBounds } from '@routine/domain/service/LocalDay';
import { assertDate, assertDoneBy, markId, normalizeSkip } from '@routine/domain/service/MarkRules';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { turnOn } from '@routine/domain/service/RotationTurn';
import { isDueOn, weekTarget } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 174 FR 2-4, 10-12, 15-16: an idempotent upsert of the mark of one occurrence. The task row is locked first, so
// two members ticking the same TIMES_PER_WEEK task cannot both pass the target.
export class SetTaskMarkUseCase implements UseCaseWithParams<SetMarkInput, OccurrenceData> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: SetMarkInput): Promise<OccurrenceData> {
    const input = validate(SetMarkSchema, params);

    return withRoutineErrors(async () => {
      const found = await this.marks.findTaskForMark(input.taskId);

      if (!found || !hasOwnerAccess(input.accessibleOwners, found.routine)) {
        throw new NotFoundException();
      }

      const { routine, task } = found;

      assertRoutineWritable(routine, input.accessibleOwners);

      if (task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.TASK_ARCHIVED, 'The task is archived');
      }

      assertDate({
        clock: input.clock,
        dueDate: input.dueDate,
        endDate: task.endDate,
        frequencyKind: task.frequency.kind,
        isDue: isDueOn(task, input.dueDate),
        startDate: task.startDate,
      });

      const done = input.status === RoutineMarkStatus.DONE;
      const doneById = done ? (input.doneById ?? input.userId) : null;

      if (doneById !== null) {
        assertDoneBy({
          doneById,
          memberIds:
            routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : null,
          ownerType: routine.owner,
          ownerUserId: routine.ownerId,
        });
      }

      const skip =
        input.status === RoutineMarkStatus.SKIPPED
          ? normalizeSkip(input.skipReasonKey, input.skipReason)
          : { key: null, text: null };
      const write: RoutineMarkWrite = {
        doneById,
        doneOn: input.clock.today,
        dueDate: input.dueDate,
        id: markId(task.id, input.dueDate),
        markedAt: new Date(),
        markedById: input.userId,
        skipReason: skip.text,
        skipReasonKey: skip.key,
        status: input.status as RoutineMarkStatus,
        taskId: task.id,
        turnUserId: null,
        // Spec 176: every upsert of a family task stores the current task weight (personal tasks: null).
        weight: routine.owner === OwnerType.FAMILY ? task.weight : null,
      };
      const target = weekTarget(task);
      const week = weekBounds(input.dueDate);
      const result = await this.marks.withTaskLock(task.id, async (tx) => {
        // Every other DONE of the week; replacing the mark of this very date never counts twice.
        const others =
          target !== null && task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK
            ? await tx.countDoneInRange(task.id, week.from, week.to, input.dueDate)
            : 0;

        if (target !== null && done && others >= target) {
          throw routineRefusal(RoutineErrorCode.WEEK_TARGET_REACHED, 'The weekly target is met');
        }

        // Spec 175 FR 12: a rotation task stores the turn; a replace keeps the one stored at the first write.
        const existing = await tx.find(task.id, input.dueDate);
        const turnUserId =
          task.assignmentMode === RoutineAssignmentMode.ROTATION && task.rotation !== null
            ? (existing?.turnUserId ?? turnOn(task, task.rotation, input.dueDate))
            : null;

        return { mark: await tx.upsert({ ...write, turnUserId }), others };
      });
      const dayTask: DayTask = {
        ...task,
        routine: {
          archived: routine.archivedAt !== null,
          color: routine.color,
          icon: routine.icon,
          id: routine.id,
          name: routine.name,
          ownerId: routine.ownerId,
          ownerType: routine.owner,
        },
      };

      return {
        dueDate: input.dueDate,
        mark: result.mark,
        state: occurrenceState({
          clock: input.clock,
          dueDate: input.dueDate,
          mark: result.mark,
          time: task.time,
        }),
        task: dayTask,
        ...rotationFields(task, input.dueDate, result.mark),
        week: target === null ? null : { done: result.others + (done ? 1 : 0), target },
      };
    });
  }
}
