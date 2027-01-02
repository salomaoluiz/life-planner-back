import { goalDayKey, sameGoal } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineGoalUnit } from '@routine/domain/enum';

const GOAL = { amountCents: 800, stepCents: 100, unit: RoutineGoalUnit.GLASSES, unitLabel: null };

describe('RoutineGoalEntity', () => {
  it('builds the key of a goal day', () => {
    expect(goalDayKey('task-1', '2027-01-04')).toBe('task-1|2027-01-04');
  });

  it('compares goals field by field', () => {
    expect(sameGoal(GOAL, { ...GOAL })).toBe(true);
    expect(sameGoal(GOAL, { ...GOAL, amountCents: 1000 })).toBe(false);
    expect(sameGoal(GOAL, null)).toBe(false);
    expect(sameGoal(null, null)).toBe(true);
  });
});
