import { GoalMapper } from './index';

const row = {
  archived_at: null,
  color: '#336699',
  created_at: new Date('2026-12-03T10:00:00.000Z'),
  created_by: 'user-1',
  currency: 'BRL',
  deadline_month: new Date('2027-06-01T00:00:00.000Z'),
  icon: 'printer',
  id: 'goal-1',
  item_day: 5,
  name: 'Printer',
  notes: null,
  origin_account_id: 'account-2',
  owner: 'USER' as const,
  owner_id: 'user-1',
  sources: [
    {
      account_id: null,
      asset_id: 'asset-1',
      baseline: null,
      baseline_at: null,
      cap: null,
      goal_id: 'goal-1',
      id: 'source-2',
      kind: 'ASSET' as const,
      mode: 'WHOLE_BALANCE' as const,
      position: 1,
    },
    {
      account_id: 'account-1',
      asset_id: null,
      baseline: BigInt(400000),
      baseline_at: new Date('2026-12-03T10:00:00.000Z'),
      cap: BigInt(1000000),
      goal_id: 'goal-1',
      id: 'source-1',
      kind: 'ACCOUNT' as const,
      mode: 'SINCE_START' as const,
      position: 0,
    },
  ],
  target: BigInt(300000),
  updated_at: new Date('2026-12-03T10:00:00.000Z'),
};

it('SHOULD map the row to the entity with numbers, a month and the sources in position order', () => {
  const goal = GoalMapper.toDomain(row);

  expect(goal).toMatchObject({
    deadlineMonth: '2027-06',
    id: 'goal-1',
    itemDay: 5,
    originAccountId: 'account-2',
    owner: 'USER',
    target: 300000,
  });
  expect(goal.sources.map((source) => source.id)).toEqual(['source-1', 'source-2']);
  expect(goal.sources[0]).toMatchObject({ baseline: 400000, cap: 1000000, mode: 'SINCE_START' });
  expect(goal.sources[1]).toMatchObject({ assetId: 'asset-1', baseline: null, cap: null });
});

it('SHOULD map a month row with its frozen and live came in', () => {
  const base = {
    goal_id: 'goal-1',
    month: new Date('2026-12-01T00:00:00.000Z'),
    needed: BigInt(30000),
    saved_at_start: BigInt(90000),
    skipped: false,
  };

  expect(GoalMapper.monthToDomain({ ...base, came_in: null })).toMatchObject({
    cameIn: null,
    month: '2026-12',
    needed: 30000,
    savedAtStart: 90000,
  });
  expect(GoalMapper.monthToDomain({ ...base, came_in: BigInt(34000) }).cameIn).toBe(34000);
});
