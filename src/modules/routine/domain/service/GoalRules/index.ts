import { RoutineTaskGoal } from '@routine/domain/entity/RoutineGoalEntity';
import {
  GOAL_ENTRIES_PER_DAY,
  GOAL_MAX_TOTAL,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { GoalAmount } from '@routine/domain/service/GoalAmount';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface GoalInputValue {
  amount: unknown;
  step?: unknown;
  unit: RoutineGoalUnit;
  unitLabel?: null | string;
}
export type NormalizedGoal = RoutineTaskGoal;

function invalid(field: string, reason: string): RoutineError {
  return new RoutineError(RoutineErrorCode.GOAL_INVALID, 'The goal is not valid', {
    field,
    reason,
  });
}

// Spec 191 FR 1-2: a goal lives on a personal task counting by the calendar (INTERVAL + CALENDAR); the first broken rule answers.
function assertGoal(
  input: GoalInputValue,
  ctx: {
    frequencyKind: RoutineFrequencyKind;
    ownerType: OwnerType;
    scheduleMode: RoutineScheduleMode;
  },
): NormalizedGoal {
  if (ctx.ownerType !== OwnerType.USER) {
    throw new RoutineError(
      RoutineErrorCode.GOAL_PERSONAL_ONLY,
      'Only personal routines have a goal',
      { reason: 'OWNER' },
    );
  }

  if (
    ctx.frequencyKind !== RoutineFrequencyKind.INTERVAL ||
    ctx.scheduleMode !== RoutineScheduleMode.CALENDAR
  ) {
    throw new RoutineError(
      RoutineErrorCode.GOAL_FREQUENCY_NOT_ALLOWED,
      'A goal needs a repeating task counted by the calendar',
    );
  }

  const label = GoalAmount.validateLabel(input.unit, input.unitLabel);

  if (!label.ok) {
    throw invalid('unitLabel', 'LABEL');
  }

  const amount = GoalAmount.parse(input.amount, input.unit);

  if (!amount.ok) {
    throw invalid('amount', amount.reason);
  }

  const step = GoalAmount.parse(input.step ?? 1, input.unit);

  if (!step.ok) {
    throw invalid('step', step.reason);
  }

  return {
    amountCents: amount.cents,
    stepCents: step.cents,
    unit: input.unit,
    unitLabel: label.label ?? null,
  };
}
// Spec 191 FR 22: the goal of a template task. Nothing or a frequency that takes no goal (not INTERVAL + CALENDAR) gives null
// (dropped silently, as the 184 weight rule); a goal on an allowed frequency is validated like any goal.
function templateGoal(
  input: GoalInputValue | null | undefined,
  ctx: { frequencyKind: RoutineFrequencyKind; scheduleMode: RoutineScheduleMode },
): NormalizedGoal | null {
  if (
    input === null ||
    input === undefined ||
    ctx.frequencyKind !== RoutineFrequencyKind.INTERVAL ||
    ctx.scheduleMode !== RoutineScheduleMode.CALENDAR
  ) {
    return null;
  }

  return assertGoal(input, { ...ctx, ownerType: OwnerType.USER });
}
// An entry amount: (0, 100000] in the unit's scale.
function assertEntryAmount(value: unknown, unit: RoutineGoalUnit): number {
  const parsed = GoalAmount.parse(value, unit);

  if (!parsed.ok) {
    throw invalid('amount', parsed.reason);
  }

  return parsed.cents;
}
function assertEntryCount(count: number): void {
  if (count >= GOAL_ENTRIES_PER_DAY) {
    throw new RoutineError(RoutineErrorCode.GOAL_ENTRY_LIMIT, 'The day reached the entry limit');
  }
}
// A routine cannot go to a family while a task (active or archived) carries a goal.
function assertMovable(goalTaskCount: number): void {
  if (goalTaskCount > 0) {
    throw new RoutineError(
      RoutineErrorCode.GOAL_PERSONAL_ONLY,
      'Remove the goals before moving to a family',
      { reason: 'MOVE', taskCount: goalTaskCount },
    );
  }
}
function assertTotal(currentCents: number, addCents: number): void {
  if (currentCents + addCents > GOAL_MAX_TOTAL * 100) {
    throw invalid('amount', 'RANGE');
  }
}

export const GoalRules = {
  assertEntryAmount,
  assertEntryCount,
  assertGoal,
  assertMovable,
  assertTotal,
  templateGoal,
};
