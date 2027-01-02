import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { goalDayFixture, goalEntryFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { caller, compile, DAY, goalTask, harness } from '../goalHarness.mocks';
import { AddGoalEntryUseCase } from './index';

const input = { ...caller, amount: 1, dueDate: DAY, taskId: 'task-1' };
let setup: AddGoalEntryUseCase;

function written(totalCents: number, overrides = {}) {
  harness.goals.insertEntry.mockResolvedValue({
    day: goalDayFixture({ entryCount: 2, totalCents }),
    entry: goalEntryFixture(),
    ...overrides,
  });
}

beforeEach(async () => {
  setup = await compile(AddGoalEntryUseCase);
});

describe('AddGoalEntryUseCase', () => {
  it('SHOULD ask for the DONE mark when a 7 of 8 day gets the 8th', async () => {
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ totalCents: 700 }));
    written(800);

    const result = await setup.execute(input);

    expect(result.transition).toBe('MARK_DONE');
    expect(result.replayed).toBe(false);
    expect(harness.marks.withTaskLock).toHaveBeenCalledWith('task-1', expect.any(Function));
    expect(harness.goals.insertEntry).toHaveBeenCalledWith(
      expect.objectContaining({ amountCents: 100, dueDate: DAY, loggedById: 'user-1' }),
    );
  });

  it('SHOULD change nothing at 8 of 8 with a DONE mark and another entry (total 9)', async () => {
    const mark = markFixture({ status: RoutineMarkStatus.DONE });

    harness.tx.find.mockResolvedValue(mark);
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ totalCents: 800 }));
    written(900);

    expect((await setup.execute(input)).transition).toBe('NONE');
  });

  it('SHOULD give back the stored entry of a repeated client id and write nothing', async () => {
    harness.goals.findEntryByClientId.mockResolvedValue(goalEntryFixture({ clientId: 'c-1' }));
    harness.goals.findDay.mockResolvedValue(goalDayFixture());

    const result = await setup.execute({
      ...input,
      clientId: '11111111-1111-4111-8111-111111111111',
    });

    expect(result.replayed).toBe(true);
    expect(result.transition).toBe('NONE');
    expect(harness.goals.insertEntry).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a skipped day with OCCURRENCE_SKIPPED', async () => {
    harness.tx.find.mockResolvedValue(markFixture({ status: RoutineMarkStatus.SKIPPED }));

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'OCCURRENCE_SKIPPED' }),
    });
  });

  it('SHOULD refuse the 101st entry with GOAL_ENTRY_LIMIT', async () => {
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ entryCount: 100 }));

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'GOAL_ENTRY_LIMIT' }),
    });
    expect(harness.goals.insertEntry).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a total above 1,000,000 with GOAL_INVALID RANGE', async () => {
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ totalCents: 100_000_000 }));

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_INVALID',
        details: { field: 'amount', reason: 'RANGE' },
      }),
    });
  });

  it('SHOULD refuse a decimal amount on glasses with SCALE', async () => {
    await expect(setup.execute({ ...input, amount: 1.5 })).rejects.toMatchObject({
      response: expect.objectContaining({ details: { field: 'amount', reason: 'SCALE' } }),
    });
  });

  it('SHOULD refuse a task without goal with GOAL_NOT_SET', async () => {
    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture(),
      task: goalTask({ goal: null }),
    });

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'GOAL_NOT_SET' }),
    });
  });

  it('SHOULD refuse tomorrow with GOAL_DATE_NOT_ALLOWED FUTURE', async () => {
    await expect(setup.execute({ ...input, dueDate: '2026-12-24' })).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_DATE_NOT_ALLOWED',
        details: { reason: 'FUTURE' },
      }),
    });
  });

  it('SHOULD refuse an archived task and an unreadable one', async () => {
    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture(),
      task: goalTask({ archivedAt: new Date() }),
    });
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_ARCHIVED' }),
    });

    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ owner: OwnerType.USER, ownerId: 'other' }),
      task: goalTask(),
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
