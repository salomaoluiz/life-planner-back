import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';

import { setup, stockSpies } from './index.mocks';

const today = '2026-12-24';
const links = [{ itemId: 'i1', position: 0, quantity: 0.2, unit: 'kilogram' as const }];
function task(overrides: Record<string, unknown> = {}) {
  return {
    endDate: null,
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    links,
    routineArchived: false,
    taskArchived: false,
    taskId: 't1',
    ...overrides,
  };
}

describe('GetTasksStockDemandsUseCase', () => {
  it('SHOULD turn a daily task of 200 g into 0.2 per day with no end', async () => {
    stockSpies.findDemandTasks.mockResolvedValue([task()]);

    await expect(setup.execute({ taskIds: ['t1'], today })).resolves.toEqual({
      rows: [
        {
          dailyQuantity: 0.2,
          itemId: 'i1',
          sourceId: 't1',
          sourceType: 'ROUTINE_TASK',
          unit: 'kilogram',
          until: null,
        },
      ],
      sources: [{ sourceId: 't1', sourceType: 'ROUTINE_TASK' }],
    });
  });

  it('SHOULD average a weekly task over the week and use the end date as until', async () => {
    stockSpies.findDemandTasks.mockResolvedValue([
      task({
        endDate: '2027-01-31',
        frequency: {
          interval: 1,
          kind: RoutineFrequencyKind.INTERVAL,
          unit: RecurrenceUnit.WEEK,
          weekdays: [1, 4],
        },
      }),
    ]);

    const { rows } = await setup.execute({ taskIds: ['t1'], today });

    expect(rows[0]).toMatchObject({ dailyQuantity: 0.057143, until: '2027-01-31' });
  });

  it('SHOULD use t/7 for times per week and the interval of a task counted from the last time done', async () => {
    stockSpies.findDemandTasks.mockResolvedValue([
      task({ frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 } }),
      task({
        frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
        taskId: 't2',
      }),
    ]);

    const { rows } = await setup.execute({ taskIds: ['t1', 't2'], today });

    expect(rows.map((row) => row.dailyQuantity)).toEqual([0.085714, 0.1]);
  });

  it('SHOULD produce no row for archived tasks, archived routines, ONCE tasks and ended tasks, but keep every source', async () => {
    stockSpies.findDemandTasks.mockResolvedValue([
      task({ taskArchived: true, taskId: 'a' }),
      task({ routineArchived: true, taskId: 'b' }),
      task({ frequency: { kind: RoutineFrequencyKind.ONCE }, taskId: 'c' }),
      task({ endDate: '2026-12-01', taskId: 'd' }),
    ]);

    const result = await setup.execute({ taskIds: ['a', 'b', 'c', 'd', 'gone'], today });

    expect(result.rows).toEqual([]);
    expect(result.sources.map((source) => source.sourceId)).toEqual(['a', 'b', 'c', 'd', 'gone']);
  });

  it('SHOULD read nothing for no ids', async () => {
    await expect(setup.execute({ taskIds: [], today })).resolves.toEqual({ rows: [], sources: [] });
    expect(stockSpies.findDemandTasks).not.toHaveBeenCalled();
  });
});
