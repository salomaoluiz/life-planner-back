import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { goalDayFixture, goalEntryFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';

import { caller, compile, DAY, goalTask, harness } from '../goalHarness.mocks';
import { DeleteGoalEntryUseCase } from './index';

const last = { ...caller, dueDate: DAY, last: true as const, taskId: 'task-1' };
let setup: DeleteGoalEntryUseCase;

beforeEach(async () => {
  setup = await compile(DeleteGoalEntryUseCase);
});

describe('DeleteGoalEntryUseCase', () => {
  it('SHOULD ask to undo the DONE mark when the last entry of an 8 of 8 day goes', async () => {
    harness.tx.find.mockResolvedValue(markFixture({ status: RoutineMarkStatus.DONE }));
    harness.goals.deleteLastEntry.mockResolvedValue({
      day: goalDayFixture({ totalCents: 700 }),
      entry: goalEntryFixture({ amountCents: 100 }),
    });

    const result = await setup.execute(last);

    expect(result.transition).toBe('UNDO_DONE');
    expect(result.removedEntryId).toBe('entry-1');
    expect(harness.goals.deleteLastEntry).toHaveBeenCalledWith('task-1', DAY);
  });

  it('SHOULD change nothing when the day stays at the goal', async () => {
    harness.tx.find.mockResolvedValue(markFixture({ status: RoutineMarkStatus.DONE }));
    harness.goals.deleteLastEntry.mockResolvedValue({
      day: goalDayFixture({ totalCents: 800 }),
      entry: goalEntryFixture({ amountCents: 100 }),
    });

    expect((await setup.execute(last)).transition).toBe('NONE');
  });

  it('SHOULD answer 404 GOAL_ENTRY_NOT_FOUND on an empty day', async () => {
    harness.goals.deleteLastEntry.mockResolvedValue(null);

    await expect(setup.execute(last)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'GOAL_ENTRY_NOT_FOUND' }),
      status: 404,
    });
  });

  it('SHOULD delete by id after checking the date window of the entry', async () => {
    harness.goals.findEntry.mockResolvedValue(goalEntryFixture({ dueDate: DAY }));
    harness.goals.deleteEntry.mockResolvedValue({
      day: goalDayFixture({ totalCents: 0 }),
      entry: goalEntryFixture(),
    });

    const result = await setup.execute({ ...caller, entryId: 'entry-1' });

    expect(result.dueDate).toBe(DAY);
    expect(harness.goals.deleteEntry).toHaveBeenCalledWith('entry-1');
  });

  it('SHOULD answer 404 for an unknown entry and 422 for a date outside the window', async () => {
    harness.goals.findEntry.mockResolvedValue(null);
    await expect(setup.execute({ ...caller, entryId: 'x' })).rejects.toMatchObject({ status: 404 });

    harness.goals.findEntry.mockResolvedValue(goalEntryFixture({ dueDate: '2026-12-14' }));
    await expect(setup.execute({ ...caller, entryId: 'entry-1' })).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_DATE_NOT_ALLOWED',
        details: { reason: 'TOO_OLD' },
      }),
    });
  });

  it('SHOULD keep the mark of a task whose goal was removed', async () => {
    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture(),
      task: goalTask({ goal: null }),
    });
    harness.tx.find.mockResolvedValue(markFixture({ status: RoutineMarkStatus.DONE }));
    harness.goals.deleteLastEntry.mockResolvedValue({
      day: goalDayFixture({ totalCents: 100 }),
      entry: goalEntryFixture(),
    });

    expect((await setup.execute(last)).transition).toBe('NONE');
  });
});
