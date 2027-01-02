import {
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { GoalRules } from '@routine/domain/service/GoalRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const OK = {
  frequencyKind: RoutineFrequencyKind.INTERVAL,
  ownerType: OwnerType.USER,
  scheduleMode: RoutineScheduleMode.CALENDAR,
};

function refusal(work: () => unknown): RoutineError {
  try {
    work();
  } catch (error) {
    return error as RoutineError;
  }
  throw new Error('did not throw');
}

describe('GoalRules', () => {
  it('normalizes a goal with the default step', () => {
    expect(GoalRules.assertGoal({ amount: 8, unit: RoutineGoalUnit.GLASSES }, OK)).toEqual({
      amountCents: 800,
      stepCents: 100,
      unit: RoutineGoalUnit.GLASSES,
      unitLabel: null,
    });
  });

  it('refuses a family owner', () => {
    const error = refusal(() =>
      GoalRules.assertGoal(
        { amount: 8, unit: RoutineGoalUnit.GLASSES },
        { ...OK, ownerType: OwnerType.FAMILY },
      ),
    );

    expect(error.code).toBe(RoutineErrorCode.GOAL_PERSONAL_ONLY);
    expect(error.details).toEqual({ reason: 'OWNER' });
  });

  it.each([RoutineFrequencyKind.TIMES_PER_WEEK, RoutineFrequencyKind.ONCE])(
    'refuses the frequency kind %s',
    (frequencyKind) => {
      expect(
        refusal(() =>
          GoalRules.assertGoal(
            { amount: 8, unit: RoutineGoalUnit.GLASSES },
            { ...OK, frequencyKind },
          ),
        ).code,
      ).toBe(RoutineErrorCode.GOAL_FREQUENCY_NOT_ALLOWED);
    },
  );

  it('refuses a task counting from the last time done', () => {
    expect(
      refusal(() =>
        GoalRules.assertGoal(
          { amount: 8, unit: RoutineGoalUnit.GLASSES },
          { ...OK, scheduleMode: RoutineScheduleMode.FROM_LAST_DONE },
        ),
      ).code,
    ).toBe(RoutineErrorCode.GOAL_FREQUENCY_NOT_ALLOWED);
  });

  it('refuses CUSTOM without a label and a label of 21 characters', () => {
    const none = refusal(() =>
      GoalRules.assertGoal({ amount: 1, unit: RoutineGoalUnit.CUSTOM }, OK),
    );
    const long = refusal(() =>
      GoalRules.assertGoal(
        { amount: 1, unit: RoutineGoalUnit.CUSTOM, unitLabel: 'x'.repeat(21) },
        OK,
      ),
    );

    expect(none.details).toEqual({ field: 'unitLabel', reason: 'LABEL' });
    expect(long.details).toEqual({ field: 'unitLabel', reason: 'LABEL' });
  });

  it('refuses a decimal amount on an integer unit and a bad step', () => {
    expect(
      refusal(() => GoalRules.assertGoal({ amount: 1.5, unit: RoutineGoalUnit.GLASSES }, OK))
        .details,
    ).toEqual({ field: 'amount', reason: 'SCALE' });
    expect(
      refusal(() => GoalRules.assertGoal({ amount: 2, step: 0, unit: RoutineGoalUnit.KM }, OK))
        .details,
    ).toEqual({ field: 'step', reason: 'RANGE' });
  });

  it('checks the move, the entry count, the total and the entry amount', () => {
    expect(() => GoalRules.assertMovable(0)).not.toThrow();
    expect(refusal(() => GoalRules.assertMovable(2)).details).toEqual({
      reason: 'MOVE',
      taskCount: 2,
    });
    expect(() => GoalRules.assertEntryCount(99)).not.toThrow();
    expect(refusal(() => GoalRules.assertEntryCount(100)).code).toBe(
      RoutineErrorCode.GOAL_ENTRY_LIMIT,
    );
    expect(() => GoalRules.assertTotal(99_900_000, 100_000)).not.toThrow();
    expect(refusal(() => GoalRules.assertTotal(100_000_000, 1)).details).toEqual({
      field: 'amount',
      reason: 'RANGE',
    });
    expect(GoalRules.assertEntryAmount(2.5, RoutineGoalUnit.KM)).toBe(250);
    expect(refusal(() => GoalRules.assertEntryAmount(2.5, RoutineGoalUnit.PAGES)).details).toEqual({
      field: 'amount',
      reason: 'SCALE',
    });
  });
});
