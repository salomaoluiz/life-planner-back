import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { rewardFixture, settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { UpdateRoutineRewardUseCase } from './index';

describe('UpdateRoutineRewardUseCase', () => {
  let setup: UpdateRoutineRewardUseCase;

  beforeEach(async () => {
    setup = await compile(UpdateRoutineRewardUseCase);
    harness.points.findReward.mockResolvedValue(rewardFixture());
    harness.tx.findReward.mockResolvedValue(rewardFixture());
    harness.tx.updateReward.mockResolvedValue(rewardFixture({ points: 150 }));
  });

  it('SHOULD change only the points AND keep the name, its key AND the description', async () => {
    await setup.execute({ ...caller, id: 'w-1', points: 150 });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.updateReward).toHaveBeenCalledWith('w-1', {
      description: null,
      name: 'Breakfast in bed',
      nameKey: 'breakfast in bed',
      points: 150,
    });
  });

  it('SHOULD let a reward keep its own name AND refuse the name of another active reward', async () => {
    harness.tx.findActiveRewardByKey.mockResolvedValue(rewardFixture());
    await setup.execute({ ...caller, id: 'w-1', name: 'BREAKFAST in bed' });

    expect(harness.tx.updateReward).toHaveBeenCalledTimes(1);

    harness.tx.findActiveRewardByKey.mockResolvedValue(rewardFixture({ id: 'w-2' }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1', name: 'Movie' }))).toMatchObject({
      code: 'REWARD_NAME_TAKEN',
      status: 409,
    });
  });

  it('SHOULD answer 404 for a missing OR archived reward OR one of another family', async () => {
    harness.points.findReward.mockResolvedValue(null);

    expect(await failure(setup.execute({ ...caller, id: 'x', points: 5 }))).toMatchObject({
      status: 404,
    });

    harness.points.findReward.mockResolvedValue(rewardFixture({ archivedAt: new Date() }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1', points: 5 }))).toMatchObject({
      status: 404,
    });

    harness.points.findReward.mockResolvedValue(rewardFixture({ familyId: 'fam-x' }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1', points: 5 }))).toMatchObject({
      status: 404,
    });
  });

  it('SHOULD answer 422 POINTS_DISABLED while points are off', async () => {
    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1', points: 5 }))).toMatchObject({
      code: 'POINTS_DISABLED',
    });
  });
});
