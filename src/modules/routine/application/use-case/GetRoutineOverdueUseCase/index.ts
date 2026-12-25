import { ForbiddenException, Inject } from '@nestjs/common';

import { OverdueQueryInput, OverdueQuerySchema } from '@routine/application/dto/Overdue';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { isOwnerArchived, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { DayRoutine } from '@routine/domain/entity/DayTask';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { MISSED_STREAK_LOOKBACK_DAYS, ROUTINE_MARK_WINDOW_DAYS } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildOverdue, OverdueResult } from '@routine/domain/service/OverdueList';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export type OverdueData = {
  markWindowStart: string;
  routines: Map<string, { readOnly: boolean } & DayRoutine>;
  today: string;
} & OverdueResult;

// Spec 179 FR 8-11, 17-22: three reads (tasks, marks of 67 days plus every mark of the ONCE tasks, overrides of family tasks);
// grouping, the missed rule and the alerts are pure (`OverdueList`).
export class GetRoutineOverdueUseCase implements UseCaseWithParams<OverdueQueryInput, OverdueData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: OverdueQueryInput): Promise<OverdueData> {
    const input = validate(OverdueQuerySchema, params);
    const { clock, userId } = input;

    return withRoutineErrors(async () => {
      const owners =
        input.ownerId === undefined
          ? input.accessibleOwners
          : input.accessibleOwners.filter((access) => access.ownerId === input.ownerId);

      if (owners.length === 0) {
        throw new ForbiddenException();
      }

      const now = input.now ?? new Date();
      const familyIds = [
        ...new Set(
          owners
            .filter((access) => access.owner === OwnerType.FAMILY)
            .map((access) => access.ownerId),
        ),
      ];
      const loadedTasks = await this.marks.findDayTasks(owners);
      // The 60 days of the alerts plus the 7 days of a TIMES_PER_WEEK week that starts before them.
      const from = addDays(clock.today, -(MISSED_STREAK_LOOKBACK_DAYS + ROUTINE_MARK_WINDOW_DAYS));
      const marks = await this.marks.findMarks({
        from,
        ...markScope(loadedTasks),
        taskIds: loadedTasks.map((task) => task.id),
        to: clock.today,
      });
      const tasks = attachFloating(loadedTasks, marks);
      const familyTaskIds = tasks
        .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
        .map((task) => task.id);
      const overrides = new Map<string, RoutineTurnOverride>(
        (familyTaskIds.length === 0
          ? []
          : await this.swaps.findOverridesBetween(familyTaskIds, from, clock.today)
        ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
      );
      const memberIdsByFamily = new Map<string, ReadonlySet<string>>(
        familyIds.map((familyId) => [
          familyId,
          new Set(input.memberIdsByFamily.get(familyId) ?? []),
        ]),
      );
      const memberIds = new Set<string>([...memberIdsByFamily.values()].flatMap((ids) => [...ids]));
      const result = buildOverdue({
        archivedOwnerIds: new Set(
          input.accessibleOwners
            .filter((access) => access.owner === OwnerType.FAMILY && access.archived)
            .map((access) => access.ownerId),
        ),
        clock,
        marks,
        memberIds,
        memberIdsByFamily,
        now,
        overrides,
        tasks,
        viewerId: userId,
      });
      const routines = new Map<string, { readOnly: boolean } & DayRoutine>();

      for (const entry of [...result.overdue, ...result.missed]) {
        const routine = entry.task.routine;

        routines.set(routine.id, {
          ...routine,
          readOnly: isOwnerArchived(input.accessibleOwners, {
            owner: routine.ownerType,
            ownerId: routine.ownerId,
          }),
        });
      }

      for (const alert of result.alerts) {
        const task = tasks.find((candidate) => candidate.id === alert.taskId);

        if (task && !routines.has(task.routine.id)) {
          routines.set(task.routine.id, {
            ...task.routine,
            readOnly: isOwnerArchived(input.accessibleOwners, {
              owner: task.routine.ownerType,
              ownerId: task.routine.ownerId,
            }),
          });
        }
      }

      return {
        ...result,
        markWindowStart: addDays(clock.today, -ROUTINE_MARK_WINDOW_DAYS),
        routines,
        today: clock.today,
      };
    });
  }
}
