import { buildGoal, buildGoalSource } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { computeOverlaps } from './index';

function mine(overrides = {}) {
  return {
    accountId: 'account-savings',
    assetId: null,
    cap: null,
    kind: 'ACCOUNT' as const,
    mode: 'WHOLE_BALANCE' as const,
    ...overrides,
  };
}
const other = buildGoal({ id: 'goal-2', name: 'Trip fund', sources: [buildGoalSource()] });

it('SHOULD name the other goal WHEN the same account counts whole in both (AC 6)', () => {
  expect(computeOverlaps([mine()], [other], [])).toEqual([
    { goalId: 'goal-2', name: 'Trip fund', sourceId: 'account-savings', sourceKind: 'ACCOUNT' },
  ]);
});

it('SHOULD drop the warning WHEN this source has a cap', () => {
  expect(computeOverlaps([mine({ cap: 100000 })], [other], [])).toEqual([]);
});

it('SHOULD not warn for new-money-only sources, archived goals or other accounts', () => {
  expect(computeOverlaps([mine({ mode: 'SINCE_START' })], [other], [])).toEqual([]);
  expect(computeOverlaps([mine()], [buildGoal({ archivedAt: new Date(), id: 'g3' })], [])).toEqual(
    [],
  );
  expect(computeOverlaps([mine({ accountId: 'account-9' })], [other], [])).toEqual([]);
});

it('SHOULD warn about a trip goal that holds the same account and treat an asset as whole', () => {
  const trips = [
    {
      capped: false,
      id: 'account-savings',
      kind: 'ACCOUNT' as const,
      tripId: 'trip-1',
      tripName: 'Viagem · Rome',
    },
    {
      capped: true,
      id: 'asset-1',
      kind: 'ASSET' as const,
      tripId: 'trip-2',
      tripName: 'Viagem · Paris',
    },
  ];

  expect(
    computeOverlaps(
      [mine(), mine({ accountId: null, assetId: 'asset-1', kind: 'ASSET' })],
      [],
      trips,
    ),
  ).toEqual([
    { name: 'Viagem · Rome', sourceId: 'account-savings', sourceKind: 'ACCOUNT', tripId: 'trip-1' },
    { name: 'Viagem · Paris', sourceId: 'asset-1', sourceKind: 'ASSET', tripId: 'trip-2' },
  ]);
});
