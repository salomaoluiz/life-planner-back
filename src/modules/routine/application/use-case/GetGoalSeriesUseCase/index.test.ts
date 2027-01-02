import { goalDayFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';

import { compile, harness } from '../goalHarness.mocks';
import { GetGoalSeriesUseCase } from './index';

const base = {
  countFrom: '2026-12-01',
  currentGoalCents: 1000,
  dueDates: ['2026-12-21', '2026-12-22', '2026-12-23'],
  from: '2026-11-24',
  skippedDates: [] as string[],
  taskId: 'task-1',
  to: '2026-12-23',
  today: '2026-12-23',
};
let setup: GetGoalSeriesUseCase;

beforeEach(async () => {
  setup = await compile(GetGoalSeriesUseCase);
});

describe('GetGoalSeriesUseCase', () => {
  it('SHOULD read the range once and keep the stored goal of each day next to the current one', async () => {
    harness.goals.findSeries.mockResolvedValue([
      goalDayFixture({ dueDate: '2026-12-21', goalCents: 800, totalCents: 800 }),
      goalDayFixture({ dueDate: '2026-12-22', goalCents: 800, totalCents: 600 }),
    ]);

    const result = await setup.execute(base);

    expect(harness.goals.findSeries).toHaveBeenCalledTimes(1);
    expect(harness.goals.findSeries).toHaveBeenCalledWith('task-1', '2026-11-24', '2026-12-23');
    expect(result.series?.currentGoal).toBe(10);
    expect(result.series?.average).toBe(7);
    expect(result.series?.days[0]).toEqual({ date: '2026-12-21', goal: 8, total: 8 });
    expect(result.stored).toHaveLength(2);
  });

  it('SHOULD answer no series for a task that never had a goal', async () => {
    harness.goals.findSeries.mockResolvedValue([]);

    expect((await setup.execute({ ...base, currentGoalCents: null })).series).toBeNull();
  });

  it('SHOULD keep the series of a task whose goal was removed (stored days)', async () => {
    harness.goals.findSeries.mockResolvedValue([
      goalDayFixture({ dueDate: '2026-12-22', goalCents: 800, totalCents: 400 }),
    ]);

    const result = await setup.execute({ ...base, currentGoalCents: null });

    expect(result.series?.currentGoal).toBe(8);
  });
});
