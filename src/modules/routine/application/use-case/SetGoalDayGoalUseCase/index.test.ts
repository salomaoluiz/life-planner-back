import { goalDayFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';

import { compile, DAY, harness } from '../goalHarness.mocks';
import { SetGoalDayGoalUseCase } from './index';

const input = { dueDate: DAY, goalCents: 1000, taskId: 'task-1' };
let setup: SetGoalDayGoalUseCase;

beforeEach(async () => {
  setup = await compile(SetGoalDayGoalUseCase);
});

describe('SetGoalDayGoalUseCase', () => {
  it('SHOULD undo the DONE mark when the goal goes from 8 to 10 with 8 logged', async () => {
    harness.goals.setDayGoal.mockResolvedValue(
      goalDayFixture({ goalCents: 1000, totalCents: 800 }),
    );
    harness.tx.find.mockResolvedValue(markFixture({ status: RoutineMarkStatus.DONE }));

    expect((await setup.execute(input))?.transition).toBe('UNDO_DONE');
    expect(harness.goals.setDayGoal).toHaveBeenCalledWith('task-1', DAY, 1000);
  });

  it('SHOULD mark the day done when the goal goes from 10 to 8 with 8 logged', async () => {
    harness.goals.setDayGoal.mockResolvedValue(goalDayFixture({ goalCents: 800, totalCents: 800 }));

    expect((await setup.execute({ ...input, goalCents: 800 }))?.transition).toBe('MARK_DONE');
  });

  it('SHOULD do nothing when today has no goal day', async () => {
    harness.goals.setDayGoal.mockResolvedValue(null);

    expect(await setup.execute(input)).toBeNull();
    expect(harness.tx.find).not.toHaveBeenCalled();
  });
});
