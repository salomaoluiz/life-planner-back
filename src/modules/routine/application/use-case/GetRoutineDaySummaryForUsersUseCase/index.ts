import { Inject } from '@nestjs/common';

import { DaySummaryForUsersInput, DaySummaryForUsersSchema } from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { ROUTINE_MARK_WINDOW_DAYS } from '@routine/domain/enum';
import {
  IRoutineMarkRepository,
  IRoutineNoticeRepository,
  IRoutineSwapRepository,
  muteKey,
} from '@routine/domain/repository';
import { addDays, clockIn } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildDayLines, DayLines } from '@routine/domain/service/RoutineDayLines';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 180 FR 11-13: the routine lines of the daily summary for a PAGE of users. ONE read of the day tasks for the union of
// their owners, ONE of the marks, ONE of the overrides and ONE of the mutes (4 reads), then the pure `RoutineDayLines` per
// user with that user's own clock. A user without a visible task gets no entry value (`null` lines).
export class GetRoutineDaySummaryForUsersUseCase implements UseCaseWithParams<
  DaySummaryForUsersInput,
  Map<string, DayLines>
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: DaySummaryForUsersInput): Promise<Map<string, DayLines>> {
    const input = validate(DaySummaryForUsersSchema, params);
    const result = new Map<string, DayLines>();

    if (input.users.length === 0) {
      return result;
    }

    const todays = input.users.map((user) => clockIn(user.timeZone, input.now).today).sort();
    const owners = new Map<string, { owner: OwnerType; ownerId: string }>();

    for (const user of input.users) {
      for (const access of user.accessibleOwners.filter((entry) => !entry.archived)) {
        owners.set(ownerKey(access.owner, access.ownerId), {
          owner: access.owner,
          ownerId: access.ownerId,
        });
      }
    }

    const loadedTasks = await this.marks.findDayTasks([...owners.values()]);

    if (loadedTasks.length === 0) {
      return result;
    }

    // The week of a TIMES_PER_WEEK task starts up to 6 days before today; the open past reaches 7 days back.
    const from = addDays(todays[0], -(ROUTINE_MARK_WINDOW_DAYS + 7));
    const to = addDays(todays[todays.length - 1], ROUTINE_MARK_WINDOW_DAYS);
    const marks = await this.marks.findMarks({
      from,
      ...markScope(loadedTasks),
      taskIds: loadedTasks.map((task) => task.id),
      to,
    });
    const tasks = attachFloating(loadedTasks, marks);
    const familyTaskIds = tasks
      .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
      .map((task) => task.id);
    const overrides = new Map<string, RoutineTurnOverride>(
      (familyTaskIds.length === 0
        ? []
        : await this.swaps.findOverridesBetween(familyTaskIds, from, to)
      ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
    );
    const mutes = await this.notices.findMutes([...new Set(tasks.map((task) => task.routine.id))]);

    for (const user of input.users) {
      const visible = tasks.filter(
        (task) =>
          hasOwnerAccess(
            user.accessibleOwners.filter((access) => !access.archived),
            { owner: task.routine.ownerType, ownerId: task.routine.ownerId },
          ) &&
          (task.routine.ownerType === OwnerType.FAMILY || task.routine.ownerId === user.userId),
      );
      const muted = new Set(
        [...new Set(visible.map((task) => task.routine.id))].filter((routineId) =>
          mutes.has(muteKey(routineId, user.userId)),
        ),
      );

      result.set(
        user.userId,
        buildDayLines({
          clock: clockIn(user.timeZone, input.now),
          marks,
          memberIdsByFamily: new Map(
            [...user.memberIdsByFamily].map(([familyId, ids]) => [familyId, new Set(ids)]),
          ),
          mutedRoutineIds: muted,
          now: input.now,
          overrides,
          tasks: visible,
          userId: user.userId,
        }),
      );
    }

    return result;
  }
}
