import { ForbiddenException, Inject } from '@nestjs/common';

import { DayQueryInput, DayQuerySchema } from '@routine/application/dto/Mark';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { DayRoutine } from '@routine/domain/entity/DayTask';
import {
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineErrorCode,
  RoutineFrequencyKind,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { build, DayResult } from '@routine/domain/service/DayOccurrences';
import { addDays } from '@routine/domain/service/LocalDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface DayData extends DayResult {
  date: string;
  routines: Map<string, { readOnly: boolean } & DayRoutine>;
}

// Spec 174 FR 7-12: two reads (the active tasks of the readable owners, the marks of the window), the rest is pure.
export class GetRoutineDayUseCase implements UseCaseWithParams<DayQueryInput, DayData> {
  constructor(@Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository) {}

  async execute(params: DayQueryInput): Promise<DayData> {
    const input = validate(DayQuerySchema, params);
    const { clock } = input;
    const date = input.date ?? clock.today;

    return withRoutineErrors(async () => {
      if (
        date < addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS) ||
        date > addDays(clock.today, ROUTINE_MARK_WINDOW_DAYS)
      ) {
        throw new RoutineError(RoutineErrorCode.DATE_OUT_OF_RANGE, 'The day is out of range');
      }

      const owners =
        input.ownerId === undefined
          ? input.accessibleOwners
          : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

      if (owners.length === 0) {
        throw new ForbiddenException();
      }

      const tasks = await this.marks.findDayTasks(owners);
      // The week of a TIMES_PER_WEEK task reaches 6 days beyond the window, hence the extra week on each side.
      const first = date < clock.today ? date : clock.today;
      const last = date > clock.today ? date : clock.today;
      const marks = await this.marks.findMarks({
        from: addDays(first, -ROUTINE_MARK_WINDOW_DAYS),
        onceTaskIds: tasks
          .filter((task) => task.frequency.kind === RoutineFrequencyKind.ONCE)
          .map((task) => task.id),
        taskIds: tasks.map((task) => task.id),
        to: addDays(last, ROUTINE_MARK_WINDOW_DAYS),
      });
      const day = build({ clock, date, marks, tasks });
      const routines = new Map<string, { readOnly: boolean } & DayRoutine>();

      for (const list of [day.items, day.previous, day.upcoming, day.weekGoals]) {
        for (const occurrence of list) {
          const routine = occurrence.task.routine;

          routines.set(routine.id, {
            ...routine,
            readOnly: isOwnerArchived(input.accessibleOwners, {
              owner: routine.ownerType,
              ownerId: routine.ownerId,
            }),
          });
        }
      }

      return { ...day, date, routines };
    });
  }
}
