import { Inject } from '@nestjs/common';

import { MissedStreaksInput, MissedStreaksSchema } from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  MISSED_STREAK_LOOKBACK_DAYS,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineAssignmentMode,
} from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildTaskAlerts } from '@routine/domain/service/OverdueList';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 180 decision 9: a streak whose first miss is older than this many days is not re-sent (the 60 day lookback window
// would slide its start date every day and resend it).
const STREAK_START_MAX_AGE_DAYS = MISSED_STREAK_LOOKBACK_DAYS - ROUTINE_MARK_WINDOW_DAYS;
// The turn alert text names the last three missed dates.
const COPY_DUE_DATES = 3;

export interface MissedStreakEntry {
  count: number;
  // Newest first, at most three (for the copy).
  dueDates: string[];
  familyId: string;
  memberId: string;
  mode: 'ASSIGNEE' | 'ROTATION';
  routineId: string;
  routineName: string;
  // The oldest missed date of the streak: part of the dedupe key, so a streak that only grows sends nothing again.
  streakStartDate: string;
  taskId: string;
  taskName: string;
}

// Spec 180 FR 15-16: the turn alerts of the family tasks of the owners, ready to be notified. Three reads (tasks, marks of 67
// days, overrides) like `GetRoutineOverdueUseCase`; the rule itself is the pure `buildTaskAlerts` of spec 179.
export class GetMissedStreaksUseCase implements UseCaseWithParams<
  MissedStreaksInput,
  MissedStreakEntry[]
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: MissedStreaksInput): Promise<MissedStreakEntry[]> {
    const input = validate(MissedStreaksSchema, params);
    const { clock } = input;
    const families = input.accessibleOwners.filter(
      (access) => access.owner === OwnerType.FAMILY && !access.archived,
    );

    if (families.length === 0) {
      return [];
    }

    const loadedTasks = (await this.marks.findDayTasks(families)).filter(
      (task) => task.routine.ownerType === OwnerType.FAMILY,
    );

    if (loadedTasks.length === 0) {
      return [];
    }

    const from = addDays(clock.today, -(MISSED_STREAK_LOOKBACK_DAYS + ROUTINE_MARK_WINDOW_DAYS));
    const marks = await this.marks.findMarks({
      from,
      ...markScope(loadedTasks),
      taskIds: loadedTasks.map((task) => task.id),
      to: clock.today,
    });
    const tasks = attachFloating(loadedTasks, marks);
    const overrides = new Map<string, RoutineTurnOverride>(
      (
        await this.swaps.findOverridesBetween(
          tasks.map((task) => task.id),
          from,
          clock.today,
        )
      ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
    );
    const alerts = buildTaskAlerts({
      archivedOwnerIds: new Set(),
      clock,
      marks,
      memberIdsByFamily: new Map(
        families.map((family) => [
          family.ownerId,
          new Set(input.memberIdsByFamily.get(family.ownerId) ?? []),
        ]),
      ),
      overrides,
      tasks,
    });
    const oldest = addDays(clock.today, -STREAK_START_MAX_AGE_DAYS);
    const entries: MissedStreakEntry[] = [];

    for (const alert of alerts) {
      const task = tasks.find((candidate) => candidate.id === alert.taskId);

      if (!task) {
        continue;
      }

      const streakStartDate = alert.dueDates[alert.dueDates.length - 1];

      if (streakStartDate < oldest) {
        continue;
      }

      entries.push({
        count: alert.count,
        dueDates: alert.dueDates.slice(0, COPY_DUE_DATES),
        familyId: task.routine.ownerId,
        memberId: alert.userId,
        mode: task.assignmentMode === RoutineAssignmentMode.ROTATION ? 'ROTATION' : 'ASSIGNEE',
        routineId: task.routine.id,
        routineName: task.routine.name,
        streakStartDate,
        taskId: task.id,
        taskName: task.name,
      });
    }

    return entries;
  }
}
