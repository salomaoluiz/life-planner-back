import { RoutineGoalUnit } from '@routine/domain/enum';
import { GoalAmount } from '@routine/domain/service/GoalAmount';
import { PARSE_CASES } from '@routine/domain/service/GoalAmount/fixtures';

describe('GoalAmount', () => {
  it.each(PARSE_CASES)('parses $value as $unit', ({ unit, value, want }) => {
    expect(GoalAmount.parse(value, unit)).toEqual(want);
  });

  it('refuses a non numeric value as RANGE', () => {
    expect(GoalAmount.parse('abc', RoutineGoalUnit.KM)).toEqual({ ok: false, reason: 'RANGE' });
    expect(GoalAmount.parse(undefined, RoutineGoalUnit.KM)).toEqual({ ok: false, reason: 'RANGE' });
  });

  it('reads the scale of each unit', () => {
    expect(GoalAmount.scaleFor(RoutineGoalUnit.GLASSES)).toBe(0);
    expect(GoalAmount.scaleFor(RoutineGoalUnit.ML)).toBe(0);
    expect(GoalAmount.scaleFor(RoutineGoalUnit.HOURS)).toBe(2);
    expect(GoalAmount.scaleFor(RoutineGoalUnit.CUSTOM)).toBe(2);
  });

  it('sums hundredths exactly', () => {
    const sum = [2.5, 0.1, 0.2].reduce((total, value) => {
      const parsed = GoalAmount.parse(value, RoutineGoalUnit.KM);

      return total + (parsed.ok ? parsed.cents : 0);
    }, 0);

    expect(GoalAmount.toNumber(sum)).toBe(2.8);
  });

  it('builds the chips from the step', () => {
    expect(GoalAmount.chips(100)).toEqual([1, 2, 3, 5]);
    expect(GoalAmount.chips(50)).toEqual([0.5, 1, 1.5, 2.5]);
  });

  it('validates the label only for CUSTOM', () => {
    expect(GoalAmount.validateLabel(RoutineGoalUnit.CUSTOM, '  voltas ')).toEqual({
      label: 'voltas',
      ok: true,
    });
    expect(GoalAmount.validateLabel(RoutineGoalUnit.CUSTOM, undefined)).toEqual({ ok: false });
    expect(GoalAmount.validateLabel(RoutineGoalUnit.CUSTOM, 'x'.repeat(21))).toEqual({ ok: false });
    expect(GoalAmount.validateLabel(RoutineGoalUnit.KM, 'ignored')).toEqual({ ok: true });
  });
});
