import { GoalDayState } from '@routine/domain/service/GoalDayState';
import { DAY_STATE_CASES } from '@routine/domain/service/GoalDayState/fixtures';

describe('GoalDayState', () => {
  it.each(DAY_STATE_CASES)('answers $want for $name', ({ input, want }) => {
    expect(GoalDayState.goalDayState(input)).toBe(want);
  });
});
