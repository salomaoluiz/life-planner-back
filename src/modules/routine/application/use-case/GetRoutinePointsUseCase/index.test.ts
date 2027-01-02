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

import { GetRoutinePointsUseCase } from './index';

const base = {
  ...caller,
  familyId: 'fam-1',
  memberIds: ['user-1', 'user-2', 'user-3'],
  today: '2026-12-24',
};

describe('GetRoutinePointsUseCase', () => {
  let setup: GetRoutinePointsUseCase;

  beforeEach(async () => {
    setup = await compile(GetRoutinePointsUseCase);
  });

  it('SHOULD fold the balances, the goal, the rewards AND the requests in the members order', async () => {
    harness.points.readOverview.mockResolvedValue({
      monthTotals: [
        { earned: 1240, month: '2026-12' },
        { earned: 1610, month: '2026-11' },
        { earned: 1380, month: '2026-10' },
      ],
      requests: [
        redemptionFixture({ id: 'q1', requestedById: 'user-1' }),
        redemptionFixture({ id: 'q2', requestedById: 'user-2' }),
      ],
      rewards: [rewardFixture()],
      settings: settingsFixture({
        goalPoints: 1500,
        goalReward: 'Dinner out',
        goalUpdatedById: 'user-2',
      }),
      totals: new Map([
        ['user-1', { earned: 390, earnedThisMonth: 420, reserved: 120, spent: 50 }],
        ['user-2', { earned: 515, earnedThisMonth: 560, reserved: 0, spent: 0 }],
      ]),
    });

    const result = await setup.execute(base);

    expect(result.members).toEqual([
      { available: 220, balance: 340, earnedThisMonth: 420, reserved: 120, userId: 'user-1' },
      { available: 515, balance: 515, earnedThisMonth: 560, reserved: 0, userId: 'user-2' },
      { available: 0, balance: 0, earnedThisMonth: 0, reserved: 0, userId: 'user-3' },
    ]);
    expect(result.goal).toEqual({
      earned: 1240,
      months: [
        { earned: 0, month: '2026-09' },
        { earned: 1380, month: '2026-10' },
        { earned: 1610, month: '2026-11' },
      ],
      points: 1500,
      reached: false,
      reward: 'Dinner out',
      updatedById: 'user-2',
    });
    expect(
      result.requests.map((request) => [request.id, request.canCancel, request.canConfirm]),
    ).toEqual([
      ['q1', true, false],
      ['q2', false, true],
    ]);
    expect(harness.points.readOverview).toHaveBeenCalledTimes(1);
    expect(harness.points.readOverview).toHaveBeenCalledWith({
      familyId: 'fam-1',
      month: '2026-12',
      months: ['2026-12', '2026-11', '2026-10', '2026-09'],
    });
  });

  it('SHOULD answer only the switch WHEN points are off OR the family has no row', async () => {
    harness.points.readOverview.mockResolvedValue({
      monthTotals: [],
      requests: [redemptionFixture()],
      rewards: [rewardFixture()],
      settings: settingsFixture({ enabled: false }),
      totals: new Map(),
    });

    expect(await setup.execute(base)).toMatchObject({
      enabled: false,
      goal: null,
      members: [],
      requests: [],
      rewards: [],
    });

    harness.points.readOverview.mockResolvedValue({
      monthTotals: [],
      requests: [],
      rewards: [],
      settings: null,
      totals: new Map(),
    });

    expect(await setup.execute(base)).toMatchObject({ enabled: false, enabledAt: null });
  });

  it('SHOULD mark the goal reached WHEN it was stored for the month even after an undo', async () => {
    harness.points.readOverview.mockResolvedValue({
      monthTotals: [{ earned: 1400, month: '2026-12' }],
      requests: [],
      rewards: [],
      settings: settingsFixture({
        goalPoints: 1500,
        goalReachedMonth: '2026-12',
        goalReward: 'Dinner',
      }),
      totals: new Map(),
    });

    expect((await setup.execute(base)).goal?.reached).toBe(true);
  });

  it('SHOULD flag a read-only archived family AND refuse a family the caller is not in', async () => {
    harness.points.readOverview.mockResolvedValue({
      monthTotals: [],
      requests: [],
      rewards: [],
      settings: settingsFixture({ familyId: 'fam-old' }),
      totals: new Map(),
    });

    expect((await setup.execute({ ...base, familyId: 'fam-old' })).readOnly).toBe(true);
    expect(await failure(setup.execute({ ...base, familyId: 'fam-x' }))).toMatchObject({
      code: 'FAMILY_NOT_FOUND',
      status: 404,
    });
    expect(harness.points.readOverview).toHaveBeenCalledTimes(1);
  });
});
