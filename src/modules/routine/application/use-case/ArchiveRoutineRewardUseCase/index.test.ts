import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { rewardFixture, settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { ArchiveRoutineRewardUseCase } from './index';

describe('ArchiveRoutineRewardUseCase', () => {
  let setup: ArchiveRoutineRewardUseCase;

  beforeEach(async () => {
    setup = await compile(ArchiveRoutineRewardUseCase);
    harness.points.findReward.mockResolvedValue(rewardFixture());
    harness.tx.findReward.mockResolvedValue(rewardFixture());
  });

  it('SHOULD archive the reward under the family lock', async () => {
    await setup.execute({ ...caller, id: 'w-1' });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.archiveReward).toHaveBeenCalledWith('w-1', expect.any(Date));
  });

  it('SHOULD answer 404 for a missing, archived OR foreign reward', async () => {
    harness.points.findReward.mockResolvedValue(null);

    expect(await failure(setup.execute({ ...caller, id: 'x' }))).toMatchObject({ status: 404 });

    harness.points.findReward.mockResolvedValue(rewardFixture({ archivedAt: new Date() }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1' }))).toMatchObject({ status: 404 });

    harness.points.findReward.mockResolvedValue(rewardFixture({ familyId: 'fam-x' }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1' }))).toMatchObject({ status: 404 });
  });

  it('SHOULD answer 404 WHEN the locked read finds it gone AND 422 while points are off', async () => {
    harness.tx.findReward.mockResolvedValue(rewardFixture({ archivedAt: new Date() }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1' }))).toMatchObject({ status: 404 });

    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute({ ...caller, id: 'w-1' }))).toMatchObject({
      code: 'POINTS_DISABLED',
    });
  });
});
