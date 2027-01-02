import { Test } from '@nestjs/testing';

import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { RoutineGoalService } from '@api/routine/v1/routine-goal.service';
import { RoutineService } from '@api/routine/v1/routine.service';
import { AddGoalEntryUseCase } from '@routine/application/use-case/AddGoalEntryUseCase';
import { DeleteGoalEntryUseCase } from '@routine/application/use-case/DeleteGoalEntryUseCase';
import { GetGoalDayUseCase } from '@routine/application/use-case/GetGoalDayUseCase';
import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { goalDayFixture, goalEntryFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

const DAY = '2026-12-23';
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const clock = { minutes: 600, today: DAY };
const spies = {
  add: jest.fn(),
  applyMarkIn: jest.fn(),
  day: jest.fn(),
  delete: jest.fn(),
  runInTransaction: jest.fn(),
  undoMarkIn: jest.fn(),
};
let service: RoutineGoalService;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());

  const module = await Test.createTestingModule({
    providers: [
      RoutineGoalService,
      {
        provide: RoutineContextService,
        useValue: {
          access: jest.fn().mockResolvedValue({ accessibleOwners: owners }),
          clock: jest.fn().mockResolvedValue({ ...clock, timeZone: 'UTC' }),
        },
      },
      { provide: Database, useValue: { runInTransaction: spies.runInTransaction } },
      {
        provide: RoutineService,
        useValue: { applyMarkIn: spies.applyMarkIn, undoMarkIn: spies.undoMarkIn },
      },
      { provide: AddGoalEntryUseCase, useValue: { execute: spies.add } },
      { provide: DeleteGoalEntryUseCase, useValue: { execute: spies.delete } },
      { provide: GetGoalDayUseCase, useValue: { execute: spies.day } },
    ],
  }).compile();

  service = module.get(RoutineGoalService);
});

function added(overrides = {}) {
  return {
    day: goalDayFixture({ totalCents: 800 }),
    entry: goalEntryFixture(),
    mark: null,
    replayed: false,
    task: taskFixture(),
    transition: 'NONE',
    ...overrides,
  };
}

describe('RoutineGoalService', () => {
  it('SHOULD apply the DONE mark ONCE with source GOAL when the entry reaches the goal (201 with the mark)', async () => {
    spies.add.mockResolvedValue(added({ transition: 'MARK_DONE' }));
    spies.applyMarkIn.mockResolvedValue({ consumption: [{ itemId: 'i-1' }], item: {} });

    const result = await service.addEntry('user-1', 'task-1', DAY, { amount: 1 });

    expect(spies.applyMarkIn).toHaveBeenCalledTimes(1);
    expect(spies.applyMarkIn).toHaveBeenCalledWith(
      { accessibleOwners: owners, clock, userId: 'user-1' },
      'task-1',
      DAY,
      { source: 'GOAL', status: 'DONE' },
    );
    expect(spies.runInTransaction).toHaveBeenCalledTimes(1);
    expect(result.status).toBe(201);
    expect(result.body.mark).toBeDefined();
    expect(result.body.consumption).toEqual([{ itemId: 'i-1' }]);
    expect(result.body.day).toMatchObject({ goal: 8, state: 'DONE', total: 8 });
    expect(result.body.entry).toMatchObject({ amount: 1, id: 'entry-1' });
  });

  it('SHOULD answer 200 on a replay and touch no mark', async () => {
    spies.add.mockResolvedValue(added({ replayed: true }));

    const result = await service.addEntry('user-1', 'task-1', DAY, {
      amount: 1,
      clientId: '11111111-1111-4111-8111-111111111111',
    });

    expect(result.status).toBe(200);
    expect(result.body.mark).toBeUndefined();
    expect(spies.applyMarkIn).not.toHaveBeenCalled();
  });

  it('SHOULD leave the mark alone when the day stays below the goal', async () => {
    spies.add.mockResolvedValue(added({ day: goalDayFixture({ totalCents: 300 }) }));

    const result = await service.addEntry('user-1', 'task-1', DAY, { amount: 1 });

    expect(result.body.day.state).toBe('IN_PROGRESS');
    expect(spies.applyMarkIn).not.toHaveBeenCalled();
  });

  it('SHOULD undo the mark ONCE with source GOAL when the last entry drops the day below the goal', async () => {
    spies.delete.mockResolvedValue({
      day: goalDayFixture({ totalCents: 700 }),
      dueDate: DAY,
      mark: markFixture({ status: RoutineMarkStatus.DONE }),
      removedEntryId: 'entry-1',
      task: taskFixture(),
      transition: 'UNDO_DONE',
    });

    const result = await service.deleteLast('user-1', 'task-1', DAY);

    expect(spies.undoMarkIn).toHaveBeenCalledTimes(1);
    expect(spies.undoMarkIn).toHaveBeenCalledWith(
      { accessibleOwners: owners, clock, userId: 'user-1' },
      'task-1',
      DAY,
      'GOAL',
    );
    expect(result).toMatchObject({ removedEntryId: 'entry-1', undoneMark: true });
    expect(result.day.state).toBe('IN_PROGRESS');
  });

  it('SHOULD not touch the mark when a delete keeps the day at the goal', async () => {
    spies.delete.mockResolvedValue({
      day: goalDayFixture({ totalCents: 800 }),
      dueDate: DAY,
      mark: markFixture({ status: RoutineMarkStatus.DONE }),
      removedEntryId: 'entry-1',
      task: taskFixture(),
      transition: 'NONE',
    });

    const result = await service.deleteEntry('user-1', 'entry-1');

    expect(spies.undoMarkIn).not.toHaveBeenCalled();
    expect(result.undoneMark).toBeUndefined();
    expect(result.day.state).toBe('DONE');
  });

  it('SHOULD shape the day read', async () => {
    spies.day.mockResolvedValue({
      allowedDates: [DAY],
      canLog: true,
      day: goalDayFixture({ totalCents: 500, unitLabel: null }),
      entries: [goalEntryFixture()],
      state: 'IN_PROGRESS',
      task: taskFixture(),
    });

    const result = await service.day('user-1', 'task-1', DAY);

    expect(result.allowedDates).toEqual([DAY]);
    expect(result.day).toMatchObject({ canLog: true, total: 5 });
    expect(result.entries[0].loggedAt).toBe('2026-12-23T12:00:00.000Z');
  });
});
