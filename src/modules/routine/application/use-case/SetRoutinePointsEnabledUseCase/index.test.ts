import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import { settingsFixture } from '@routine/domain/entity/mocks/routinePoints.fixture';

import { SetRoutinePointsEnabledUseCase } from './index';

const now = new Date('2027-01-02T12:00:00.000Z');
const base = { ...caller, familyId: 'fam-1', now };

describe('SetRoutinePointsEnabledUseCase', () => {
  let setup: SetRoutinePointsEnabledUseCase;

  beforeEach(async () => {
    setup = await compile(SetRoutinePointsEnabledUseCase);
    harness.tx.setEnabled.mockResolvedValue(settingsFixture());
  });

  it('SHOULD turn on under the family lock with who and when', async () => {
    await setup.execute({ ...base, enabled: true });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.setEnabled).toHaveBeenCalledWith(true, 'user-1', now);
  });

  it('SHOULD turn off with the same call (the datasource keeps the other columns)', async () => {
    await setup.execute({ ...base, enabled: false });

    expect(harness.tx.setEnabled).toHaveBeenCalledWith(false, 'user-1', now);
  });

  it('SHOULD refuse an archived family with 422 AND an unknown family with 404', async () => {
    expect(
      await failure(setup.execute({ ...base, enabled: true, familyId: 'fam-old' })),
    ).toMatchObject({
      status: 422,
    });
    expect(
      await failure(setup.execute({ ...base, enabled: true, familyId: 'fam-x' })),
    ).toMatchObject({
      status: 404,
    });
    expect(harness.points.withLock).not.toHaveBeenCalled();
  });
});
