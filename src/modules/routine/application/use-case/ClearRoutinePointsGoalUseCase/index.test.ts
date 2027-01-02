import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { ClearRoutinePointsGoalUseCase } from './index';

const now = new Date('2026-12-24T12:00:00.000Z');

describe('ClearRoutinePointsGoalUseCase', () => {
  let setup: ClearRoutinePointsGoalUseCase;

  beforeEach(async () => {
    setup = await compile(ClearRoutinePointsGoalUseCase);
  });

  it('SHOULD clear the goal under the family lock', async () => {
    await setup.execute({ ...caller, familyId: 'fam-1', now });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.clearGoal).toHaveBeenCalledWith('user-1', now);
  });

  it('SHOULD refuse while points are off AND an archived family', async () => {
    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute({ ...caller, familyId: 'fam-1' }))).toMatchObject({
      code: 'POINTS_DISABLED',
    });
    expect(await failure(setup.execute({ ...caller, familyId: 'fam-old' }))).toMatchObject({
      status: 422,
    });
  });
});
