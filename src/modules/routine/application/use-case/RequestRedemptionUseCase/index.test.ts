import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';
import {
  redemptionFixture,
  rewardFixture,
  settingsFixture,
} from '@routine/domain/entity/mocks/routinePoints.fixture';

import { RequestRedemptionUseCase } from './index';

const base = { ...caller, requesterName: 'Ana', rewardId: 'w-1' };

describe('RequestRedemptionUseCase', () => {
  let setup: RequestRedemptionUseCase;

  beforeEach(async () => {
    setup = await compile(RequestRedemptionUseCase);
    harness.points.findReward.mockResolvedValue(rewardFixture());
    harness.tx.findReward.mockResolvedValue(rewardFixture());
    harness.tx.availableOf.mockResolvedValue({ earned: 390, reserved: 0, spent: 50 });
    harness.tx.createRedemption.mockResolvedValue(redemptionFixture());
  });

  it('SHOULD reserve the reward points under the lock AND answer what is left available', async () => {
    const result = await setup.execute({ ...base, note: '  please ' });

    expect(harness.locks).toEqual(['fam-1']);
    expect(harness.tx.createRedemption).toHaveBeenCalledWith({
      familyId: 'fam-1',
      note: 'please',
      points: 120,
      requestedById: 'user-1',
      requestedByName: 'Ana',
      rewardId: 'w-1',
      rewardName: 'Breakfast in bed',
    });
    expect(result.available).toBe(220);
  });

  it('SHOULD answer 422 NOT_ENOUGH_POINTS with the available amount (340 balance, 120 reserved, 300 asked)', async () => {
    harness.tx.availableOf.mockResolvedValue({ earned: 390, reserved: 120, spent: 50 });
    harness.tx.findReward.mockResolvedValue(rewardFixture({ points: 300 }));

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'NOT_ENOUGH_POINTS',
      details: { available: 220 },
      status: 422,
    });
    expect(harness.tx.createRedemption).not.toHaveBeenCalled();
  });

  it('SHOULD read the availability AFTER taking the lock (the lock is what serializes two requests)', async () => {
    const order: string[] = [];

    harness.points.withLock.mockImplementation(
      async (_id: string, work: (unit: unknown) => unknown) => {
        order.push('lock');

        return work(harness.tx);
      },
    );
    harness.tx.availableOf.mockImplementation(async () => {
      order.push('available');

      return { earned: 500, reserved: 0, spent: 0 };
    });
    await setup.execute(base);

    expect(order).toEqual(['lock', 'available']);
  });

  it('SHOULD answer 422 REWARD_ARCHIVED, POINTS_DISABLED AND 404 for a reward of another family', async () => {
    harness.tx.findReward.mockResolvedValue(rewardFixture({ archivedAt: new Date() }));

    expect(await failure(setup.execute(base))).toMatchObject({
      code: 'REWARD_ARCHIVED',
      status: 422,
    });

    harness.tx.getSettings.mockResolvedValue(settingsFixture({ enabled: false }));

    expect(await failure(setup.execute(base))).toMatchObject({ code: 'POINTS_DISABLED' });

    harness.points.findReward.mockResolvedValue(rewardFixture({ familyId: 'fam-x' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 404 });
  });

  it('SHOULD refuse a note over 200 characters AND an archived family', async () => {
    expect(await failure(setup.execute({ ...base, note: 'x'.repeat(201) }))).toMatchObject({
      code: 'MESSAGE_TOO_LONG',
    });

    harness.points.findReward.mockResolvedValue(rewardFixture({ familyId: 'fam-old' }));

    expect(await failure(setup.execute(base))).toMatchObject({ status: 422 });
  });
});
