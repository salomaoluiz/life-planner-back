import { Prisma } from '@db/client';

import { setup, spies } from './index.mocks';

const DAY = new Date('2027-01-04T00:00:00.000Z');

function dayRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    due_date: DAY,
    entry_count: 1,
    goal_amount: new Prisma.Decimal('8'),
    goal_unit: 'GLASSES',
    goal_unit_label: null,
    last_logged_at: null,
    task_id: 'task-1',
    total: new Prisma.Decimal('1'),
    ...overrides,
  };
}

describe('RoutineGoalDatasource', () => {
  it('upserts the day with the goal snapshot on create and bumps the total on update', async () => {
    const datasource = await setup();

    spies.dayUpsert.mockResolvedValue(dayRow());
    spies.entryCreate.mockResolvedValue({ id: 'entry-1' });

    await datasource.insertEntry(
      {
        amountCents: 100,
        clientId: 'client-1',
        dueDate: '2027-01-04',
        goal: { amountCents: 800, unit: 'GLASSES' as never, unitLabel: null },
        loggedById: 'user-1',
        taskId: 'task-1',
      },
      'entry-1',
    );

    expect(spies.dayUpsert).toHaveBeenCalledTimes(1);
    expect(spies.dayUpsert.mock.calls[0][0]).toMatchObject({
      create: { entry_count: 1, goal_amount: '8.00', goal_unit: 'GLASSES', total: '1.00' },
      update: { entry_count: { increment: 1 }, total: { increment: '1.00' } },
    });
    expect(spies.entryCreate.mock.calls[0][0].data).toMatchObject({
      amount: '1.00',
      client_id: 'client-1',
      id: 'entry-1',
    });
  });

  it('deletes the last entry and leaves the day with total 0', async () => {
    const datasource = await setup();
    const entry = {
      amount: new Prisma.Decimal('1'),
      due_date: DAY,
      id: 'entry-1',
      task_id: 'task-1',
    };

    spies.entryFindFirst.mockResolvedValueOnce(entry).mockResolvedValueOnce(null);
    spies.dayUpdate.mockResolvedValue(dayRow({ entry_count: 0, total: new Prisma.Decimal('0') }));

    const result = await datasource.deleteLastEntry('task-1', '2027-01-04');

    expect(spies.entryDelete).toHaveBeenCalledWith({ where: { id: 'entry-1' } });
    expect(spies.dayUpdate.mock.calls[0][0].data).toMatchObject({
      entry_count: { decrement: 1 },
      last_logged_at: null,
    });
    expect(result?.day.total.toString()).toBe('0');
  });

  it('answers null when there is nothing to delete', async () => {
    const datasource = await setup();

    spies.entryFindFirst.mockResolvedValue(null);
    spies.entryFindUnique.mockResolvedValue(null);

    expect(await datasource.deleteLastEntry('task-1', '2027-01-04')).toBeNull();
    expect(await datasource.deleteEntry('missing')).toBeNull();
    expect(spies.entryDelete).not.toHaveBeenCalled();
  });

  it('reads the days of 30 pairs in ONE query', async () => {
    const datasource = await setup();
    const pairs = Array.from({ length: 30 }, (_, index) => ({
      dueDate: `2026-12-${String(index + 1).padStart(2, '0')}`,
      taskId: 'task-1',
    }));

    spies.dayFindMany.mockResolvedValue([]);
    await datasource.findDays(pairs);

    expect(spies.dayFindMany).toHaveBeenCalledTimes(1);
    expect(await datasource.findDays([])).toEqual([]);
    expect(spies.dayFindMany).toHaveBeenCalledTimes(1);
  });

  it('finds a replayed client id and counts the goal tasks', async () => {
    const datasource = await setup();

    spies.entryFindFirst.mockResolvedValue({ id: 'entry-1' });
    spies.taskCount.mockResolvedValue(2);

    expect(await datasource.findEntryByClientId('task-1', 'client-1')).toEqual({ id: 'entry-1' });
    expect(await datasource.countGoalTasksByRoutine('routine-1')).toBe(2);
    expect(spies.taskCount).toHaveBeenCalledWith({
      where: { goal_amount: { not: null }, routine_id: 'routine-1' },
    });
  });

  it('updates the goal of an existing day only', async () => {
    const datasource = await setup();

    spies.dayUpdateManyAndReturn.mockResolvedValueOnce([dayRow()]).mockResolvedValueOnce([]);

    expect(await datasource.setDayGoal('task-1', '2027-01-04', 1000)).not.toBeNull();
    expect(await datasource.setDayGoal('task-1', '2027-01-05', 1000)).toBeNull();
    expect(spies.dayUpdateManyAndReturn.mock.calls[0][0].data).toEqual({ goal_amount: '10.00' });
  });

  it('reads one day, one entry, the entries of a day and a series', async () => {
    const datasource = await setup();

    spies.dayFindUnique.mockResolvedValue(dayRow());
    spies.entryFindUnique.mockResolvedValue({ id: 'entry-1' });
    spies.entryFindMany.mockResolvedValue([]);
    spies.dayFindMany.mockResolvedValue([]);

    expect(await datasource.findDay('task-1', '2027-01-04')).not.toBeNull();
    expect(await datasource.findEntry('entry-1')).toEqual({ id: 'entry-1' });
    expect(await datasource.entriesOf('task-1', '2027-01-04')).toEqual([]);
    expect(await datasource.findSeries('task-1', '2026-12-06', '2027-01-04')).toEqual([]);
  });
});
