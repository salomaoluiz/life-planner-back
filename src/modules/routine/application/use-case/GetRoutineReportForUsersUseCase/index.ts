import { Inject } from '@nestjs/common';

import { ReportForUsersInput, ReportForUsersSchema } from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { ReportKind } from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { addDays, clockIn, weekBounds } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import {
  noticeNumbers,
  NoticePeriod,
  periodsEndingBefore,
} from '@routine/domain/service/ReportNotice';
import { buildReportUnits } from '@routine/domain/service/ReportOccurrences';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface ReportNoticeEntry {
  done: number;
  end: string;
  kind: ReportKind;
  mine: null | number;
  missed: number;
  owner: { id: string; type: OwnerType };
  rate: null | number;
  start: string;
}

// Spec 183 FR 21: the numbers of the Monday (week) and day 1 (month) report notices for a PAGE of users. ONE read of the tasks of
// the union of the owners of the users that are due, ONE of the scalar marks of the union window and ONE of the overrides (three
// grouped reads); a user whose local date has no period ending is never read for. The numbers are the closed units of each owner.
export class GetRoutineReportForUsersUseCase implements UseCaseWithParams<
  ReportForUsersInput,
  Map<string, ReportNoticeEntry[]>
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: ReportForUsersInput): Promise<Map<string, ReportNoticeEntry[]>> {
    const input = validate(ReportForUsersSchema, params);
    const result = new Map<string, ReportNoticeEntry[]>();
    const due = input.users
      .map((user) => {
        const clock = clockIn(user.timeZone, input.now);

        return { clock, periods: periodsEndingBefore(clock.today), user };
      })
      .filter((entry) => entry.periods.length > 0);

    if (due.length === 0) {
      return result;
    }

    const owners = new Map<string, { owner: OwnerType; ownerId: string }>();

    for (const { user } of due) {
      for (const access of user.accessibleOwners.filter((entry) => !entry.archived)) {
        owners.set(ownerKey(access.owner, access.ownerId), {
          owner: access.owner,
          ownerId: access.ownerId,
        });
      }
    }

    const loadedTasks = await this.marks.findWeekTasks([...owners.values()]);

    if (loadedTasks.length === 0) {
      return result;
    }

    const periods = due.flatMap((entry) => entry.periods);
    const from = periods.map((period) => weekBounds(period.start).from).sort()[0];
    const to = addDays(
      periods
        .map((period) => period.end)
        .sort()
        .reverse()[0],
      7,
    );
    const marks = await this.marks.findReportMarks({
      floatingTaskIds: markScope(loadedTasks).floatingTaskIds,
      from,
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

    for (const { clock, periods: userPeriods, user } of due) {
      const entries: ReportNoticeEntry[] = [];
      const timeZone = user.timeZone;

      for (const period of userPeriods) {
        for (const access of user.accessibleOwners.filter((entry) => !entry.archived)) {
          const ofOwner = tasks.filter((task) => belongs(task, access, user.userId));
          const entry =
            ofOwner.length === 0
              ? null
              : numbersOf({
                  access,
                  clock,
                  marks,
                  ofOwner,
                  overrides,
                  period,
                  timeZone,
                  userId: user.userId,
                });

          if (entry) {
            entries.push(entry);
          }
        }
      }

      if (entries.length > 0) {
        result.set(user.userId, entries);
      }
    }

    return result;
  }
}

// A family task of the family, or the personal task of the user (another member's personal routine never counts).
function belongs(
  task: DayTask,
  access: { owner: OwnerType; ownerId: string },
  userId: string,
): boolean {
  if (task.routine.ownerType !== access.owner || task.routine.ownerId !== access.ownerId) {
    return false;
  }

  return access.owner === OwnerType.FAMILY || access.ownerId === userId;
}
function numbersOf(input: {
  access: { owner: OwnerType; ownerId: string };
  clock: { minutes: number; today: string };
  marks: Parameters<typeof buildReportUnits>[0]['marks'];
  ofOwner: DayTask[];
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  period: NoticePeriod;
  timeZone: string;
  userId: string;
}): null | ReportNoticeEntry {
  const { access, period } = input;
  const personal = access.owner !== OwnerType.FAMILY;

  // A family needs an active routine to be reported on.
  if (!personal && input.ofOwner.every((task) => task.routine.archived)) {
    return null;
  }

  const { units } = buildReportUnits({
    clock: input.clock,
    from: period.start,
    marks: input.marks,
    overrides: input.overrides,
    tasks: input.ofOwner,
    timeZone: input.timeZone,
    until: period.end,
  });
  const inside = units.filter((unit) => unit.date >= period.start && unit.date <= period.end);

  if (inside.length === 0) {
    return null;
  }

  const numbers = noticeNumbers({ personal, units: inside, viewerId: input.userId });

  return {
    done: numbers.done,
    end: period.end,
    kind: period.kind,
    mine: numbers.mine,
    missed: numbers.missed,
    owner: { id: access.ownerId, type: access.owner },
    rate: numbers.rate,
    start: period.start,
  };
}
