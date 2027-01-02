import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { rewardFixture, settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { CreateRoutineRewardUseCase } from './index';

const base = { ...caller, familyId: 'fam-1', name: '  Café da Manhã ', points: 120 };

describe('CreateRoutineRewardUseCase', () => {
  let setup: CreateRoutineRewardUseCase;

  beforeEach(async () => {
    setup = await compile(CreateRoutineRewardUseCase);
    harness.tx.createReward.mockResolvedValue(rewardFixture());
  });

  it('SHOULD create under the lock with the trimmed name, its key AND the creator', async () => {
    await setup.execute({ ...base, description: '  ' });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.createReward).toHaveBeenCalledWith({
      createdById: 'user-1',
      description: null,
      familyId: 'fam-1',
      name: 'Café da Manhã',
      nameKey: 'cafe da manha',
      points: 120,
    });
  });

  it('SHOULD answer 409 REWARD_NAME_TAKEN WHEN an active reward has the same key', async () => {
    harness.tx.findActiveRewardByKey.mockResolvedValue(rewardFixture());

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'REWARD_NAME_TAKEN',
      status: 409,
    });
    expect(harness.tx.findActiveRewardByKey).toHaveBeenCalledWith('cafe da manha');
  });

  it('SHOULD answer 422 REWARD_LIMIT at 50 active rewards', async () => {
    harness.tx.countActiveRewards.mockResolvedValue(50);

    expect(await failure(setup.execute(base))).toMatchObject({ code: 'REWARD_LIMIT', status: 422 });
  });

  it('SHOULD answer 422 POINTS_DISABLED while points are off AND 422 for an archived family', async () => {
    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'POINTS_DISABLED',
      status: 422,
    });
    expect(await failure(setup.execute({ ...base, familyId: 'fam-old' }))).toMatchObject({
      status: 422,
    });
  });

  it('SHOULD refuse an invalid reward before the lock', async () => {
    await expect(setup.execute({ ...base, points: 0 })).rejects.toThrow();
    expect(harness.points.withLock).not.toHaveBeenCalled();
  });
});
