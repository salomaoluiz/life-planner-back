import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  ROUTINE_NOTICE_NAMES,
  RoutineGoalUnit,
  RoutineTimeKind,
} from '@routine/domain/enum';
import {
  build,
  byDueDate,
  byOrder,
  listOpenPast,
  OccurrenceData,
} from '@routine/domain/service/DayOccurrences';
import { GoalAmount } from '@routine/domain/service/GoalAmount';
import { addDays, LocalClock } from '@routine/domain/service/LocalDay';
import { missedDay } from '@routine/domain/service/MissedRule';
import { recipientsOf } from '@routine/domain/service/RoutineNoticeRecipients';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface DayLine {
  count: number;
  more: number;
  names: LineName[];
}
export interface DayLines {
  // Spec 191 FR 21: the goal tasks of today that are still open (up to 3 names with their goal).
  habits: ({ names: HabitName[] } & Omit<DayLine, 'names'>) | null;
  overdue: ({ lastChance: boolean } & DayLine) | null;
  today: ({ timed: number } & DayLine) | null;
}
export interface HabitName {
  goal: number;
  name: string;
  unit: RoutineGoalUnit;
  unitLabel?: string;
}
export interface LineName {
  lastChance?: boolean;
  name: string;
  time?: string;
}

function lineOf(
  items: OccurrenceData[],
  nameOf: (item: OccurrenceData) => LineName,
): DayLine | null {
  if (items.length === 0) {
    return null;
  }

  const names = items.slice(0, ROUTINE_NOTICE_NAMES).map(nameOf);

  return { count: items.length, more: items.length - names.length, names };
}

// Spec 180 FR 11-13: what the daily summary says about the routines of ONE user. `today` = the unmarked occurrences due on
// the user's local date that belong to them (FR 3, any time kind, TIMES_PER_WEEK while its week target is open), `overdue` =
// the OVERDUE ones (never MISSED) they own or that are on a personal routine (the 179 `myOverdueCount` set). Muted routines
// are left out. `tasks` are the tasks of the user's owners (a family's tasks need its member ids).
export function buildDayLines(input: {
  clock: LocalClock;
  marks: RoutineTaskMarkEntity[];
  memberIdsByFamily: ReadonlyMap<string, ReadonlySet<string>>;
  mutedRoutineIds: ReadonlySet<string>;
  now: Date;
  overrides: ReadonlyMap<string, RoutineTurnOverride>;
  tasks: DayTask[];
  userId: string;
}): DayLines {
  const { clock, marks, memberIdsByFamily, mutedRoutineIds, now, overrides, userId } = input;
  const tasks = input.tasks.filter((task) => !mutedRoutineIds.has(task.routine.id));
  const day = build({
    clock,
    date: clock.today,
    marks,
    now,
    overrides,
    tasks,
    viewerId: userId,
  });
  const mineToday = day.items
    .filter((item) => item.mark === null)
    .filter((item) =>
      recipientsOf({
        dueDate: item.dueDate,
        memberIds: memberIdsByFamily.get(item.task.routine.ownerId) ?? new Set<string>(),
        overrides,
        task: item.task,
      }).userIds.includes(userId),
    );
  const tomorrow = addDays(clock.today, 1);
  const overdue = listOpenPast({ clock, marks, now, overrides, tasks, viewerId: userId })
    .filter(
      (item) =>
        item.state === OccurrenceStateValue.OVERDUE &&
        (item.task.routine.ownerType === OwnerType.USER || item.ownerUserId === userId),
    )
    .map((item) => ({
      item,
      lastChance: missedDay(item.task, item.dueDate)?.day === tomorrow,
    }))
    .sort((a, b) => Number(b.lastChance) - Number(a.lastChance) || byDueDate(a.item, b.item));
  const todayLine = lineOf(mineToday.sort(byOrder), (item) =>
    item.task.time.kind === RoutineTimeKind.EXACT
      ? { name: item.task.name, time: item.task.time.time }
      : { name: item.task.name },
  );
  const lastChanceByKey = new Set(
    overdue
      .filter((entry) => entry.lastChance)
      .map((entry) => `${entry.item.task.id}|${entry.item.dueDate}`),
  );
  const overdueLine = lineOf(
    overdue.map((entry) => entry.item),
    (item) => ({
      ...(lastChanceByKey.has(`${item.task.id}|${item.dueDate}`) ? { lastChance: true } : {}),
      name: item.task.name,
    }),
  );

  const habitItems = mineToday.filter((item) => item.task.goal !== null);
  const habitNames = habitItems.slice(0, ROUTINE_NOTICE_NAMES).map((item) => {
    const goal = item.task.goal as NonNullable<typeof item.task.goal>;

    return {
      goal: GoalAmount.toNumber(goal.amountCents),
      name: item.task.name,
      unit: goal.unit,
      ...(goal.unitLabel === null ? {} : { unitLabel: goal.unitLabel }),
    };
  });

  return {
    habits:
      habitItems.length === 0
        ? null
        : {
            count: habitItems.length,
            more: habitItems.length - habitNames.length,
            names: habitNames,
          },
    overdue: overdueLine
      ? { ...overdueLine, lastChance: overdue.some((entry) => entry.lastChance) }
      : null,
    today: todayLine
      ? {
          ...todayLine,
          timed: mineToday.filter((item) => item.task.time.kind === RoutineTimeKind.EXACT).length,
        }
      : null,
  };
}
