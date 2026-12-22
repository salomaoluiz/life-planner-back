import { buildGoal } from '@finance/domain/entity/mocks/GoalEntity.fixture';

import { toGoalDetail, toGoalSummary } from './goal-output';
import { viewMock } from './goal.service.mocks';

it('SHOULD map the summary: the overall amount missing, this month apart AND the ids of the sources', () => {
  const summary = toGoalSummary(
    viewMock({
      item: { id: 'item-1', status: 'RECORDED' } as never,
      left: 0,
    }),
  );

  expect(summary).toMatchObject({
    current: {
      cameIn: 34000,
      item: { id: 'item-1', status: 'RECORDED' },
      left: 0,
      month: '2026-12',
      needed: 30000,
      skipped: false,
    },
    left: 176000,
    monthsLeft: 7,
    percentBp: 4133,
    saved: 124000,
  });
  expect(summary.sources[0]).toEqual({
    accountId: 'account-savings',
    archived: false,
    cameIn: 34000,
    counted: 124000,
    id: 'source-1',
    kind: 'ACCOUNT',
    mode: 'WHOLE_BALANCE',
    name: 'Savings',
    rateMissing: false,
    value: 124000,
  });
});

it('SHOULD leave out the cap WHEN there is none and the mode of an asset', () => {
  const summary = toGoalSummary(
    viewMock({
      sources: [
        {
          accountId: null,
          assetId: 'asset-1',
          cap: 5000,
          id: 's2',
          kind: 'ASSET',
          mode: 'WHOLE_BALANCE',
        } as never,
      ],
    }),
  );

  expect(summary.sources[0]).toMatchObject({ assetId: 'asset-1', cap: 5000 });
  expect(summary.sources[0]).not.toHaveProperty('mode');
});

it('SHOULD show 0 months left after the deadline AND no current block for an archived goal', () => {
  const late = toGoalSummary(
    viewMock({
      goal: buildGoal({ archivedAt: new Date(), deadlineMonth: '2026-10' }),
      state: 'OVERDUE',
    }),
  );

  expect(late).toMatchObject({ archived: true, current: null, monthsLeft: 0 });
});

it('SHOULD add the notes and the overlaps to the detail', () => {
  const overlaps = [{ name: 'Trip', sourceId: 'account-savings', sourceKind: 'ACCOUNT' as const }];

  expect(toGoalDetail(viewMock(), overlaps)).toMatchObject({ notes: 'for work', overlaps });
});
