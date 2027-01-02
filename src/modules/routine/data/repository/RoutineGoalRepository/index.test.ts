import { Test } from '@nestjs/testing';

import { Prisma } from '@db/client';
import { RoutineGoalRepository } from '@routine/data/repository/RoutineGoalRepository';

const DATASOURCE = {
  countGoalTasksByRoutine: jest.fn(),
  deleteEntry: jest.fn(),
  deleteLastEntry: jest.fn(),
  entriesOf: jest.fn(),
  findDay: jest.fn(),
  findDays: jest.fn(),
  findEntry: jest.fn(),
  findEntryByClientId: jest.fn(),
  findSeries: jest.fn(),
  insertEntry: jest.fn(),
  setDayGoal: jest.fn(),
};
const DAY = {
  due_date: new Date('2027-01-04T00:00:00.000Z'),
  entry_count: 2,
  goal_amount: new Prisma.Decimal('8'),
  goal_unit: 'GLASSES',
  goal_unit_label: null,
  last_logged_at: null,
  task_id: 'task-1',
  total: new Prisma.Decimal('2.5'),
};
const ENTRY = {
  amount: new Prisma.Decimal('1.5'),
  client_id: null,
  due_date: DAY.due_date,
  id: 'entry-1',
  logged_at: new Date('2027-01-04T10:00:00.000Z'),
  logged_by_id: 'user-1',
  task_id: 'task-1',
};

async function setup(): Promise<RoutineGoalRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineGoalRepository, { provide: 'IRoutineGoalDatasource', useValue: DATASOURCE }],
  }).compile();

  return module.get(RoutineGoalRepository);
}

describe('RoutineGoalRepository', () => {
  it('keeps only the pairs asked for, keyed by task and date', async () => {
    const repository = await setup();

    DATASOURCE.findDays.mockResolvedValue([
      DAY,
      { ...DAY, due_date: new Date('2027-01-05T00:00:00.000Z') },
    ]);

    const days = await repository.findDays([{ dueDate: '2027-01-04', taskId: 'task-1' }]);

    expect([...days.keys()]).toEqual(['task-1|2027-01-04']);
    expect(days.get('task-1|2027-01-04')).toMatchObject({ goalCents: 800, totalCents: 250 });
  });

  it('inserts with a new id and maps the answer', async () => {
    const repository = await setup();

    DATASOURCE.insertEntry.mockResolvedValue({ day: DAY, entry: ENTRY });

    const result = await repository.insertEntry({
      amountCents: 150,
      clientId: null,
      dueDate: '2027-01-04',
      goal: { amountCents: 800, unit: 'GLASSES' as never, unitLabel: null },
      loggedById: 'user-1',
      taskId: 'task-1',
    });

    expect(DATASOURCE.insertEntry.mock.calls[0][1]).toEqual(expect.any(String));
    expect(result.entry.amountCents).toBe(150);
    expect(result.day.entryCount).toBe(2);
  });

  it('maps deletes and nulls', async () => {
    const repository = await setup();

    DATASOURCE.deleteLastEntry.mockResolvedValueOnce({ day: DAY, entry: ENTRY });
    DATASOURCE.deleteLastEntry.mockResolvedValueOnce(null);
    DATASOURCE.deleteEntry.mockResolvedValue(null);
    DATASOURCE.findDay.mockResolvedValue(null);
    DATASOURCE.findEntry.mockResolvedValue(ENTRY);
    DATASOURCE.findEntryByClientId.mockResolvedValue(null);
    DATASOURCE.setDayGoal.mockResolvedValue(DAY);
    DATASOURCE.entriesOf.mockResolvedValue([ENTRY]);
    DATASOURCE.findSeries.mockResolvedValue([DAY]);
    DATASOURCE.countGoalTasksByRoutine.mockResolvedValue(3);

    expect((await repository.deleteLastEntry('task-1', '2027-01-04'))?.entry.id).toBe('entry-1');
    expect(await repository.deleteLastEntry('task-1', '2027-01-04')).toBeNull();
    expect(await repository.deleteEntry('x')).toBeNull();
    expect(await repository.findDay('task-1', '2027-01-04')).toBeNull();
    expect((await repository.findEntry('entry-1'))?.amountCents).toBe(150);
    expect(await repository.findEntryByClientId('task-1', 'c')).toBeNull();
    expect((await repository.setDayGoal('task-1', '2027-01-04', 1000))?.taskId).toBe('task-1');
    expect(await repository.entriesOf('task-1', '2027-01-04')).toHaveLength(1);
    expect(await repository.findSeries('task-1', 'a', 'b')).toHaveLength(1);
    expect(await repository.countGoalTasksByRoutine('routine-1')).toBe(3);
  });
});
