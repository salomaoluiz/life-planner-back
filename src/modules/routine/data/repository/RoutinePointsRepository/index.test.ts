import { Test } from '@nestjs/testing';

import { RoutinePointsRepository } from './index';

const datasource = {
  cancelOpenByMember: jest.fn(),
  deleteByFamily: jest.fn(),
  deleteOpenByUser: jest.fn(),
  findRedemption: jest.fn(),
  findReward: jest.fn(),
  findSettingsByFamilies: jest.fn(),
  readEarnedLines: jest.fn(),
  readHomePoints: jest.fn(),
  readLedgerSummary: jest.fn(),
  readMarksTotals: jest.fn(),
  readOpenRequests: jest.fn(),
  readRedemptionLines: jest.fn(),
  readRedemptionSums: jest.fn(),
  readRewards: jest.fn(),
  withLock: jest.fn(),
};
const at = new Date('2026-12-24T12:00:00.000Z');
const settingsRow = {
  enabled: true,
  enabled_at: at,
  enabled_by_id: 'u1',
  family_id: 'f1',
  goal_points: 1500,
  goal_reached_month: null,
  goal_reward: 'Dinner out',
  goal_updated_at: at,
  goal_updated_by_id: 'u1',
};

async function setup(): Promise<RoutinePointsRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutinePointsRepository,
      { provide: 'IRoutinePointsDatasource', useValue: datasource },
    ],
  }).compile();

  return module.get(RoutinePointsRepository);
}

describe('RoutinePointsRepository', () => {
  it('SHOULD fold the overview statements into per-member totals AND month totals', async () => {
    const repository = await setup();

    datasource.findSettingsByFamilies.mockResolvedValue([settingsRow]);
    datasource.readMarksTotals.mockResolvedValue([
      { month: null, points: 390, this_month: 120, user_id: 'u1' },
      { month: '2026-12', points: 500, this_month: null, user_id: null },
      { month: '2026-11', points: 610, this_month: null, user_id: null },
    ]);
    datasource.readRedemptionSums.mockResolvedValue([
      { points: 50, requested_by_id: 'u1', status: 'CONFIRMED' },
      { points: 120, requested_by_id: 'u1', status: 'REQUESTED' },
      { points: 9, requested_by_id: null, status: 'REQUESTED' },
    ]);
    datasource.readRewards.mockResolvedValue([]);
    datasource.readOpenRequests.mockResolvedValue([]);

    const overview = await repository.readOverview({
      familyId: 'f1',
      month: '2026-12',
      months: ['2026-12', '2026-11'],
    });

    expect(overview.totals.get('u1')).toEqual({
      earned: 390,
      earnedThisMonth: 120,
      reserved: 120,
      spent: 50,
    });
    expect(overview.monthTotals).toEqual([
      { earned: 500, month: '2026-12' },
      { earned: 610, month: '2026-11' },
    ]);
    expect(overview.settings?.goalPoints).toBe(1500);
    expect(datasource.findSettingsByFamilies).toHaveBeenCalledTimes(1);
    expect(datasource.readMarksTotals).toHaveBeenCalledTimes(1);
    expect(datasource.readRedemptionSums).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read only the settings WHEN points are off', async () => {
    const repository = await setup();

    datasource.findSettingsByFamilies.mockResolvedValue([{ ...settingsRow, enabled: false }]);
    datasource.readMarksTotals.mockClear();

    const overview = await repository.readOverview({
      familyId: 'f1',
      month: '2026-12',
      months: [],
    });

    expect(overview.settings?.enabled).toBe(false);
    expect(overview.requests).toEqual([]);
    expect(datasource.readMarksTotals).not.toHaveBeenCalled();
  });

  it('SHOULD order the ledger by newest day, EARNED first, AND cut a page with a cursor', async () => {
    const repository = await setup();

    datasource.readEarnedLines.mockResolvedValue([
      {
        covered_user_name: 'Ana',
        done_on: new Date('2026-12-24T00:00:00.000Z'),
        id: 'm2',
        points: 35,
        routine_name: 'House',
        task_id: 't1',
        task_name: 'Bathroom',
        weight: 4,
      },
      {
        covered_user_name: null,
        done_on: new Date('2026-12-23T00:00:00.000Z'),
        id: 'm1',
        points: 10,
        routine_name: 'House',
        task_id: 't2',
        task_name: 'Dishes',
        weight: null,
      },
    ]);
    datasource.readRedemptionLines.mockResolvedValue([
      {
        created_at: new Date('2026-12-24T09:00:00.000Z'),
        id: 'q1',
        points: 120,
        resolved_by_name: null,
        reward_name: 'Breakfast',
        status: 'REQUESTED',
      },
    ]);
    datasource.readLedgerSummary.mockResolvedValue({ earned: 45, reserved: 120, spent: 0 });

    const page = await repository.readLedger({
      familyId: 'f1',
      limit: 2,
      month: '2026-12',
      userId: 'u1',
    });

    expect(page.items.map((item) => item.id)).toEqual(['m2', 'q1']);
    expect(page.items[0]).toMatchObject({ coveredUserName: 'Ana', kind: 'EARNED', weight: 4 });
    expect(page.nextCursor).toBe('2026-12-24|REDEMPTION|q1');
    expect(page.summary).toEqual({ earned: 45, reserved: 120, spent: 0 });
    expect(datasource.readEarnedLines).toHaveBeenCalledTimes(1);
    expect(datasource.readRedemptionLines).toHaveBeenCalledTimes(1);
  });

  it('SHOULD skip the summary AND pass the parsed cursor on the next page', async () => {
    const repository = await setup();

    datasource.readEarnedLines.mockResolvedValue([]);
    datasource.readRedemptionLines.mockResolvedValue([]);

    const page = await repository.readLedger({
      cursor: '2026-12-24|REDEMPTION|q1',
      familyId: 'f1',
      limit: 50,
      month: '2026-12',
      userId: 'u1',
    });

    expect(page).toEqual({ items: [] });
    expect(datasource.readLedgerSummary).not.toHaveBeenCalled();
    expect(datasource.readEarnedLines.mock.calls[0][0].cursor).toEqual({
      date: '2026-12-24',
      id: 'q1',
      kind: 'REDEMPTION',
    });
  });

  it('SHOULD map the home rows AND delegate the member writes', async () => {
    const repository = await setup();

    datasource.readHomePoints.mockResolvedValue([
      {
        earned: 1240,
        family_id: 'f1',
        goal_points: 1500,
        goal_reached_month: null,
        goal_reward: 'Dinner out',
        to_answer: 2,
      },
    ]);
    datasource.cancelOpenByMember.mockResolvedValue(1);
    datasource.deleteOpenByUser.mockResolvedValue(3);

    await expect(
      repository.readHomePoints({ familyIds: ['f1'], month: '2026-12', userId: 'u1' }),
    ).resolves.toEqual([
      {
        earned: 1240,
        familyId: 'f1',
        goalPoints: 1500,
        goalReachedMonth: null,
        goalReward: 'Dinner out',
        toAnswer: 2,
      },
    ]);
    await expect(repository.cancelOpenByMember('f1', 'u1', at)).resolves.toBe(1);
    await expect(repository.deleteOpenByUser('u1')).resolves.toBe(3);
  });

  it('SHOULD hand the work a unit whose calls carry the family AND map the rows', async () => {
    const repository = await setup();
    const unit = {
      availableOf: jest.fn().mockResolvedValue({ earned: 1, reserved: 0, spent: 0 }),
      createReward: jest.fn().mockResolvedValue({
        archived_at: null,
        created_at: at,
        created_by_id: 'u1',
        description: null,
        family_id: 'f1',
        id: 'w1',
        name: 'Movie',
        name_key: 'movie',
        points: 30,
        position: 3,
      }),
      getSettings: jest.fn().mockResolvedValue(settingsRow),
      maxRewardPosition: jest.fn().mockResolvedValue(2),
    };

    datasource.withLock.mockImplementation(async (_familyId, work) => work(unit));

    const result = await repository.withLock('f1', async (tx) => ({
      available: await tx.availableOf('u1'),
      reward: await tx.createReward({
        createdById: 'u1',
        description: null,
        familyId: 'f1',
        name: 'Movie',
        nameKey: 'movie',
        points: 30,
      }),
      settings: await tx.getSettings(),
    }));

    expect(unit.availableOf).toHaveBeenCalledWith('f1', 'u1');
    expect(unit.createReward.mock.calls[0][1]).toBe(3);
    expect(result.reward).toMatchObject({ id: 'w1', nameKey: 'movie', position: 3 });
    expect(result.settings).toMatchObject({ enabled: true, goalPoints: 1500 });
  });
});
