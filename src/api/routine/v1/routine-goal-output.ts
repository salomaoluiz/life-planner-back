import { GoalApiType, OccurrenceGoalApiType } from '@api/routine/v1/dto/routine-goal-shared.dto';
import { GoalDayApiType, GoalEntryApiType } from '@api/routine/v1/dto/routine-goal.dto';
import {
  goalDayKey,
  RoutineGoalDay,
  RoutineGoalEntry,
  RoutineTaskGoal,
} from '@routine/domain/entity/RoutineGoalEntity';
import { GoalAmount } from '@routine/domain/service/GoalAmount';
import { GoalDayStateValue } from '@routine/domain/service/GoalDayState';

// Spec 191: amounts travel as hundredths inside the back and leave as JSON numbers with at most 2 decimals.
const toNumber = GoalAmount.toNumber;

// `goal` of a task view (`step` always present, the label only for CUSTOM).
export function toGoalOutput(goal: RoutineTaskGoal): GoalApiType {
  return {
    amount: toNumber(goal.amountCents),
    step: toNumber(goal.stepCents),
    unit: goal.unit,
    ...(goal.unitLabel === null ? {} : { unitLabel: goal.unitLabel }),
  };
}
// `goal` of an occurrence: the day row when it exists (its stored goal and unit), else the current goal of the task with nothing logged.
// A task without a goal has none.
export function goalOf(
  days: ReadonlyMap<string, RoutineGoalDay>,
  task: { goal: null | RoutineTaskGoal; id: string },
  dueDate: string,
): { goal?: OccurrenceGoalApiType } {
  if (task.goal === null) {
    return {};
  }

  const day = days.get(goalDayKey(task.id, dueDate));
  const unit = day?.unit ?? task.goal.unit;
  const label = day ? day.unitLabel : task.goal.unitLabel;

  return {
    goal: {
      goal: toNumber(day?.goalCents ?? task.goal.amountCents),
      ...(day?.lastLoggedAt ? { lastLoggedAt: day.lastLoggedAt.toISOString() } : {}),
      step: toNumber(task.goal.stepCents),
      total: toNumber(day?.totalCents ?? 0),
      unit,
      ...(label === null ? {} : { unitLabel: label }),
    },
  };
}
export function toGoalDayOutput(input: {
  canLog: boolean;
  day: RoutineGoalDay;
  state: GoalDayStateValue;
}): GoalDayApiType {
  const { canLog, day, state } = input;

  return {
    canLog,
    dueDate: day.dueDate,
    entryCount: day.entryCount,
    goal: toNumber(day.goalCents),
    ...(day.lastLoggedAt ? { lastLoggedAt: day.lastLoggedAt.toISOString() } : {}),
    state,
    taskId: day.taskId,
    total: toNumber(day.totalCents),
    unit: day.unit,
    ...(day.unitLabel === null ? {} : { unitLabel: day.unitLabel }),
  };
}
export function toGoalEntryOutput(entry: RoutineGoalEntry): GoalEntryApiType {
  return {
    amount: toNumber(entry.amountCents),
    id: entry.id,
    loggedAt: entry.loggedAt.toISOString(),
  };
}
// `goal` of a history day: the row stored on the day (goal and unit of that day), else, for a closed due day of a task that has a goal,
// the current goal with nothing logged. Other days (today without entries, future) carry none.
export function historyGoalOf(
  days: ReadonlyMap<string, RoutineGoalDay>,
  task: { goal: null | RoutineTaskGoal; id: string },
  date: string,
  today: string,
): { goal?: OccurrenceGoalApiType } {
  const day = days.get(goalDayKey(task.id, date));

  if (!day) {
    return task.goal !== null && date < today ? goalOf(days, task, date) : {};
  }

  return {
    goal: {
      goal: toNumber(day.goalCents),
      ...(day.lastLoggedAt ? { lastLoggedAt: day.lastLoggedAt.toISOString() } : {}),
      step: toNumber(task.goal?.stepCents ?? 100),
      total: toNumber(day.totalCents),
      unit: day.unit,
      ...(day.unitLabel === null ? {} : { unitLabel: day.unitLabel }),
    },
  };
}
