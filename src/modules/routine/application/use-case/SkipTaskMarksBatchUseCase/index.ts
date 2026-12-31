import { Inject, NotFoundException } from '@nestjs/common';

import { SkipBatchInput, SkipBatchSchema } from '@routine/application/dto/Mark';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { DayTask } from '@routine/domain/entity/DayTask';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { IRoutineMarkRepository, RoutineMarkWrite } from '@routine/domain/repository';
import { OccurrenceData, ownerFields } from '@routine/domain/service/DayOccurrences';
import { onlyOpenDate } from '@routine/domain/service/FloatingSchedule';
import { assertBatchDate, markId, normalizeSkip } from '@routine/domain/service/MarkRules';
import { isOpenOlderAllowed } from '@routine/domain/service/MarkScope';
import { hasOwner, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { isDueOn } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 179 FR 14: skip up to 14 open dates of one task, all or nothing. Under the task lock it reads the marks and overrides of
// the dates, checks every date, then ONE insert and ONE update that expires the open swap requests.
export class SkipTaskMarksBatchUseCase implements UseCaseWithParams<
  SkipBatchInput,
  OccurrenceData[]
> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: SkipBatchInput): Promise<OccurrenceData[]> {
    const input = validate(SkipBatchSchema, params);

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

      const floating = task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;
      if (floating && input.dueDates.length > 1) {
        throw routineRefusal(
          RoutineErrorCode.MARK_DATE_NOT_DUE,
          'A task counting from the last time done has one open date',
        );
      }

      const skip = normalizeSkip(input.skipReasonKey, input.skipReason);
      const isFamily = routine.owner === OwnerType.FAMILY;
      const rotation =
        task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
      const markedAt = new Date();
      const result = await this.marks.withTaskLock(task.id, async (tx) => {
        const existing = new Set(
          (await tx.findMany(task.id, input.dueDates)).map((mark) => mark.dueDate),
        );
        const overrides = new Map<string, RoutineTurnOverride>(
          (isFamily ? await tx.findOverrides(task.id, input.dueDates) : []).map((override) => [
            ownerKey(task.id, override.dueDate),
            override,
          ]),
        );

        // Spec 185: a task counting from the last time done has ONE open date; it is the only one a batch can skip.
        const latest = floating ? ((await tx.latest(task.id)) ?? null) : null;
        const scheduled = floating ? attachFloating([task], latest ? [latest] : [])[0] : task;

        for (const dueDate of input.dueDates) {
          assertBatchDate({
            clock: input.clock,
            dueDate,
            endDate: task.endDate,
            frequencyKind: task.frequency.kind,
            isDue: floating
              ? onlyOpenDate(scheduled, [dueDate]).length === 1
              : isDueOn(task, dueDate),
            marked: existing.has(dueDate),
            openOlderAllowed: isOpenOlderAllowed(task),
            startDate: task.startDate,
            state: occurrenceState({ clock: input.clock, dueDate, mark: null, task: scheduled }),
          });
        }

        // Spec 178 FR 5: a family task that has an owner stores the turn of each date.
        const writes: RoutineMarkWrite[] = input.dueDates.map((dueDate) => ({
          doneById: null,
          doneOn: input.clock.today,
          dueDate,
          id: markId(task.id, dueDate),
          markedAt,
          markedById: input.userId,
          skipReason: skip.text,
          skipReasonKey: skip.key,
          status: RoutineMarkStatus.SKIPPED,
          taskId: task.id,
          turnUserId:
            isFamily && (hasOwner(task, rotation) || overrides.has(ownerKey(task.id, dueDate)))
              ? ownerOn(scheduled, rotation, overrides, dueDate)
              : null,
          weight: isFamily ? task.weight : null,
        }));
        const marks = await tx.createMany(writes);

        // Spec 177 FR 10: marking (or skipping) closes the OPEN requests that hold these occurrences.
        await tx.expireOpenRequestsOn(task.id, input.dueDates);

        return { marks, overrides };
      });
      const dayTask: DayTask = {
        ...task,
        // Spec 185: the write paths build the day task without a room (the reads carry it).
        room: null,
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
      const byDate = new Map(result.marks.map((mark) => [mark.dueDate, mark]));

      return input.dueDates.flatMap((dueDate) => {
        const mark = byDate.get(dueDate);

        return mark
          ? [
              {
                canRequest: false,
                dueDate,
                mark,
                missedOn: null,
                request: null,
                state: occurrenceState({ clock: input.clock, dueDate, mark, task }),
                task: dayTask,
                ...ownerFields(task, dueDate, mark, result.overrides),
                week: null,
              },
            ]
          : [];
      });
    });
  }
}
