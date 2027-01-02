import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { goalDayFixture, goalEntryFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';

import { caller, compile, DAY, goalTask, harness } from '../goalHarness.mocks';
import { GetGoalDayUseCase } from './index';

const input = {
  accessibleOwners: caller.accessibleOwners,
  clock: caller.clock,
  dueDate: DAY,
  taskId: 'task-1',
};
let setup: GetGoalDayUseCase;

beforeEach(async () => {
  setup = await compile(GetGoalDayUseCase);
});

describe('GetGoalDayUseCase', () => {
  it('SHOULD answer the stored day with its entries and the allowed dates', async () => {
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ totalCents: 500 }));
    harness.goals.entriesOf.mockResolvedValue([goalEntryFixture()]);

    const result = await setup.execute(input);

    expect(result.state).toBe('IN_PROGRESS');
    expect(result.canLog).toBe(true);
    expect(result.entries).toHaveLength(1);
    expect(result.allowedDates[0]).toBe(DAY);
  });

  it('SHOULD answer the current goal with total 0 for a date without a day', async () => {
    const result = await setup.execute(input);

    expect(result.day).toMatchObject({ entryCount: 0, goalCents: 800, totalCents: 0 });
    expect(result.day.lastLoggedAt).toBeNull();
  });

  it('SHOULD state DONE from the mark and SKIPPED with no logging', async () => {
    harness.goals.findDay.mockResolvedValue(goalDayFixture({ totalCents: 800 }));
    harness.marks.findTaskMarks.mockResolvedValue([
      markFixture({ dueDate: DAY, status: RoutineMarkStatus.DONE }),
    ]);
    expect((await setup.execute(input)).state).toBe('DONE');

    harness.marks.findTaskMarks.mockResolvedValue([
      markFixture({ dueDate: DAY, status: RoutineMarkStatus.SKIPPED }),
    ]);

    const skipped = await setup.execute(input);

    expect(skipped.state).toBe('SKIPPED');
    expect(skipped.canLog).toBe(false);
  });

  it('SHOULD mark a past day with entries as PARTIAL and without entries as EMPTY', async () => {
    harness.goals.findDay.mockResolvedValue(
      goalDayFixture({ dueDate: '2026-12-21', totalCents: 300 }),
    );
    expect((await setup.execute({ ...input, dueDate: '2026-12-21' })).state).toBe('PARTIAL');

    harness.goals.findDay.mockResolvedValue(null);
    expect((await setup.execute({ ...input, dueDate: '2026-12-21' })).state).toBe('EMPTY');
  });

  it('SHOULD refuse a task without goal and day with GOAL_NOT_SET', async () => {
    harness.marks.findTaskForMark.mockResolvedValue({
      routine: routineFixture(),
      task: goalTask({ goal: null }),
    });

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'GOAL_NOT_SET' }),
    });
  });
});
