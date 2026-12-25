import { Inject } from '@nestjs/common';

import { TaskTurnsInput, TaskTurnsSchema } from '@routine/application/dto/Swap';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { loadReadable, rotationOf } from '@routine/application/service/SwapOccurrence';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineScheduleMode,
  SWAP_FEEDBACK_HOURS,
  SWAP_REQUEST_DAYS_AHEAD,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { inOpenRequest, requestable, viewerRequest } from '@routine/domain/service/DayOccurrences';
import { onlyOpenDate } from '@routine/domain/service/FloatingSchedule';
import { addDays } from '@routine/domain/service/LocalDay';
import { ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { dueDatesBetween } from '@routine/domain/service/RoutineSchedule';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface TaskTurnItem {
  canRequest: boolean;
  dueDate: string;
  override: null | RoutineTurnOverride;
  ownerUserId: null | string;
  request: null | RoutineSwapRequestEntity;
}
export interface TaskTurnsData {
  items: TaskTurnItem[];
  task: {
    familyId: null | string;
    id: string;
    name: string;
    routineId: string;
    routineName: string;
    time: TaskTimeOfDay;
    weight: number;
  };
}

// Spec 177 decision 3: the owner, override and request of each due date of one task outside the +-7 of the day read
// (the task, the overrides, the marks and the requests: 4 reads).
export class GetTaskTurnsUseCase implements UseCaseWithParams<TaskTurnsInput, TaskTurnsData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: TaskTurnsInput): Promise<TaskTurnsData> {
    const input = validate(TaskTurnsSchema, params);
    const { clock, userId } = input;

    return withRoutineErrors(async () => {
      const from = input.from ?? clock.today;
      const to = input.to ?? addDays(clock.today, SWAP_REQUEST_DAYS_AHEAD);

      if (
        from > to ||
        from < addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS) ||
        to > addDays(clock.today, SWAP_REQUEST_DAYS_AHEAD)
      ) {
        throw new RoutineError(RoutineErrorCode.DATE_OUT_OF_RANGE, 'The range is out of bounds');
      }

      const { routine, task: stored } = await loadReadable(
        this.marks,
        input.accessibleOwners,
        input.taskId,
      );
      const isFamily = routine.owner === OwnerType.FAMILY;
      const now = input.now ?? new Date();
      const header = {
        familyId: isFamily ? routine.ownerId : null,
        id: stored.id,
        name: stored.name,
        routineId: routine.id,
        routineName: routine.name,
        time: stored.time,
        weight: stored.weight,
      };

      if (stored.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
        return { items: [], task: header };
      }

      // Spec 185: a task counting from the last time done reads its marks first (its dates come from them) and only its open
      // occurrence can change hands.
      const floating = stored.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE;
      const readMarks = async (): Promise<RoutineTaskMarkEntity[]> =>
        this.marks.findMarks({
          floatingTaskIds: floating ? [stored.id] : [],
          from,
          onceTaskIds: [],
          taskIds: [stored.id],
          to,
        });
      const early = floating ? await readMarks() : null;
      const task = early === null ? stored : attachFloating([stored], early)[0];
      const dates = onlyOpenDate(task, dueDatesBetween(task, from, to));

      if (dates.length === 0) {
        return { items: [], task: header };
      }

      const overrides = new Map<string, RoutineTurnOverride>(
        (await this.swaps.findOverridesBetween([task.id], from, to)).map((override) => [
          ownerKey(override.taskId, override.dueDate),
          override,
        ]),
      );
      const markByDate = new Map(
        (early ?? (await readMarks())).map((mark) => [mark.dueDate, mark]),
      );
      const { requests } = isFamily
        ? await this.swaps.findRequestsForFamilies({
            familyIds: [routine.ownerId],
            since: new Date(now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000),
            userId,
          })
        : { requests: [] as RoutineSwapRequestEntity[] };

      return {
        items: dates.map((dueDate) => {
          const mark = markByDate.get(dueDate) ?? null;
          const owner = mark?.turnUserId ?? ownerOn(task, rotationOf(task), overrides, dueDate);

          return {
            canRequest: requestable({
              dueDate,
              mark,
              open: inOpenRequest(requests, task.id, dueDate, now),
              owner,
              routineIsFamily: isFamily,
              state: occurrenceState({ clock, dueDate, mark, task }),
              task,
              today: clock.today,
              viewerId: userId,
            }),
            dueDate,
            override: overrides.get(ownerKey(task.id, dueDate)) ?? null,
            ownerUserId: owner,
            request: viewerRequest(requests, { dueDate, now, taskId: task.id, viewerId: userId }),
          };
        }),
        task: header,
      };
    });
  }
}
