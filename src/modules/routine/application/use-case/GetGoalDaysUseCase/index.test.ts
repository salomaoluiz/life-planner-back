import { goalDayFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';

import { compile, harness } from '../goalHarness.mocks';
import { GetGoalDaysUseCase } from './index';

let setup: GetGoalDaysUseCase;

beforeEach(async () => {
  setup = await compile(GetGoalDaysUseCase);
});

describe('GetGoalDaysUseCase', () => {
  it('SHOULD read 30 pairs with ONE repository call', async () => {
    const pairs = Array.from({ length: 30 }, (_, index) => ({
      dueDate: `2026-12-${String(index + 1).padStart(2, '0')}`,
      taskId: 'task-1',
    }));
    const days = new Map([['task-1|2026-12-01', goalDayFixture()]]);

    harness.goals.findDays.mockResolvedValue(days);

    expect(await setup.execute({ pairs })).toBe(days);
    expect(harness.goals.findDays).toHaveBeenCalledTimes(1);
  });

  it('SHOULD make no read without pairs', async () => {
    expect((await setup.execute({ pairs: [] })).size).toBe(0);
    expect(harness.goals.findDays).not.toHaveBeenCalled();
  });
});
