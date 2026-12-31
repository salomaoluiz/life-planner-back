import { ForbiddenException, Inject } from '@nestjs/common';

import { WeekQueryInput, WeekQuerySchema } from '@routine/application/dto/Week';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { DayRoutine } from '@routine/domain/entity/DayTask';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  MISSED_STREAK_LOOKBACK_DAYS,
  ROUTINE_BALANCE_WEEKS,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineErrorCode,
  SWAP_FEEDBACK_HOURS,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays, daysBetween, weekBounds } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildWeek, WeekResult } from '@routine/domain/service/WeekOccurrences';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface WeekData extends WeekResult {
  days: string[];
  routines: Map<string, { readOnly: boolean } & DayRoutine>;
  today: string;
  week: string;
}

// Spec 178: the tasks (archived too), the marks of the week, the overrides and the viewer's requests; the grid itself is pure.
// Four reads for a family, two for a personal-only selection (no overrides, no requests).
export class GetRoutineWeekUseCase implements UseCaseWithParams<WeekQueryInput, WeekData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: WeekQueryInput): Promise<WeekData> {
    const input = validate(WeekQuerySchema, params);
    const { clock, userId } = input;

    return withRoutineErrors(async () => {
      const currentMonday = weekBounds(clock.today).from;
      const monday = input.week ?? currentMonday;

      if (weekBounds(monday).from !== monday) {
        throw new RoutineError(RoutineErrorCode.WEEK_NOT_MONDAY, 'The week must start on a Monday');
      }

      if (Math.abs(daysBetween(currentMonday, monday)) > ROUTINE_BALANCE_WEEKS * 7) {
        throw new RoutineError(RoutineErrorCode.WEEK_OUT_OF_RANGE, 'The week is out of range');
      }

      const owners =
        input.ownerId === undefined
          ? input.accessibleOwners
          : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

      if (owners.length === 0) {
        throw new ForbiddenException();
      }

      const week = weekBounds(monday);
      const now = input.now ?? new Date();
      const familyIds = [
        ...new Set(
          owners
            .filter((access) => access.owner === OwnerType.FAMILY)
            .map((access) => access.ownerId),
        ),
      ];
      const loadedTasks = await this.marks.findWeekTasks(owners);
      // Spec 179: the one marks read (and the overrides read) also covers the 60 days of the turn alerts, which are relative
      // to today whatever week is viewed, so the number of reads does not grow.
      const readFrom = [
        week.from,
        addDays(clock.today, -(MISSED_STREAK_LOOKBACK_DAYS + ROUTINE_MARK_WINDOW_DAYS)),
      ].sort()[0];
      const readTo = [week.to, clock.today].sort()[1];
      const marks = await this.marks.findMarks({
        floatingTaskIds: markScope(loadedTasks).floatingTaskIds,
        from: readFrom,
        onceTaskIds: [],
        taskIds: loadedTasks.map((task) => task.id),
        to: readTo,
      });
      const tasks = attachFloating(loadedTasks, marks);
      const familyTaskIds = tasks
        .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
        .map((task) => task.id);
      const overrides = new Map<string, RoutineTurnOverride>(
        (familyTaskIds.length === 0
          ? []
          : await this.swaps.findOverridesBetween(familyTaskIds, readFrom, readTo)
        ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
      );
      const requests: RoutineSwapRequestEntity[] =
        familyIds.length === 0
          ? []
          : (
              await this.swaps.findRequestsForFamilies({
                familyIds,
                since: new Date(now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000),
                userId,
              })
            ).requests;
      const memberIds = new Set<string>(
        familyIds.flatMap((familyId) => input.memberIdsByFamily.get(familyId) ?? []),
      );
      const result = buildWeek({
        archivedOwnerIds: new Set(
          input.accessibleOwners
            .filter((access) => access.owner === OwnerType.FAMILY && access.archived)
            .map((access) => access.ownerId),
        ),
        clock,
        marks,
        memberIds,
        memberIdsByFamily: new Map(
          [...input.memberIdsByFamily].map(([familyId, ids]) => [familyId, new Set(ids)]),
        ),
        now,
        overrides,
        requests,
        showUnassigned: familyIds.length > 0,
        tasks,
        viewerId: userId,
        week,
      });
      const routines = new Map<string, { readOnly: boolean } & DayRoutine>();

      for (const task of [
        ...result.items.map((item) => item.task),
        ...result.goals.map((goal) => goal.task),
      ]) {
        routines.set(task.routine.id, {
          ...task.routine,
          readOnly: isOwnerArchived(input.accessibleOwners, {
            owner: task.routine.ownerType,
            ownerId: task.routine.ownerId,
          }),
        });
      }

      return {
        ...result,
        days: Array.from({ length: 7 }, (_, index) => addDays(week.from, index)),
        routines,
        today: clock.today,
        week: week.from,
      };
    });
  }
}
