import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxKind } from '@finance/domain/enum';

import {
  effectiveDateOf,
  filterInbox,
  inboxShare,
  isUpcomingProjection,
  signedAmountOf,
  toProjectionItems,
  toUpcomingProjectionItem,
} from './index';

function build(overrides: Record<string, unknown> = {}) {
  return Object.assign(new FinanceInboxItemEntityFixture().build(), overrides);
}

describe('effectiveDateOf', () => {
  it('SHOULD count a past date today AND keep a future date', () => {
    expect(effectiveDateOf('2026-12-14', '2026-12-17')).toBe('2026-12-17');
    expect(effectiveDateOf('2026-12-17', '2026-12-17')).toBe('2026-12-17');
    expect(effectiveDateOf('2027-01-05', '2026-12-17')).toBe('2027-01-05');
  });
});

describe('signedAmountOf', () => {
  it('SHOULD add income AND subtract expense', () => {
    expect(signedAmountOf({ amount: 100, kind: FinanceInboxKind.INCOME })).toBe(100);
    expect(signedAmountOf({ amount: 100, kind: FinanceInboxKind.EXPENSE })).toBe(-100);
  });
});

describe('toProjectionItems', () => {
  it('SHOULD set effectiveDate, sign AND countsInBalance', () => {
    const [withAccount, noDestination] = toProjectionItems(
      [
        build({ accountId: 'account-1', amount: 5000, date: '2026-12-10' }),
        build({ amount: 4200 }),
      ],
      '2026-12-17',
    );

    expect(withAccount).toMatchObject({
      countsInBalance: true,
      effectiveDate: '2026-12-17',
      signed: -5000,
    });
    expect(noDestination.countsInBalance).toBe(false);
  });
});

describe('filterInbox', () => {
  const items = toProjectionItems(
    [
      build({ accountId: 'a', categoryId: 'c', description: 'Padaria', id: '1' }),
      build({ creditCardId: 'k', description: 'Posto', id: '2', sourceText: 'Cartão Azul' }),
      build({ description: 'Sem destino', id: '3' }),
    ],
    '2026-12-17',
  );

  it('SHOULD return every item without a filter', () => {
    expect(filterInbox(items)).toHaveLength(3);
  });

  it('SHOULD keep only the account of the filter (AC 9) AND OR it with cards', () => {
    expect(filterInbox(items, { accountIds: ['a'] }).map((item) => item.id)).toEqual(['1']);
    expect(
      filterInbox(items, { accountIds: ['a'], creditCardIds: ['k'] }).map((item) => item.id),
    ).toEqual(['1', '2']);
  });

  it('SHOULD match an item without category only when there is no category filter', () => {
    expect(filterInbox(items, { categoryIds: ['c'] }).map((item) => item.id)).toEqual(['1']);
  });

  it('SHOULD match q on description and sourceText, ignoring case and accents', () => {
    expect(filterInbox(items, { q: 'cartao' }).map((item) => item.id)).toEqual(['2']);
    expect(filterInbox(items, { q: 'PADARIA' }).map((item) => item.id)).toEqual(['1']);
  });

  it('SHOULD hide every item for paid=true AND kind=TRANSFER, keep them for paid=false', () => {
    expect(filterInbox(items, { paid: true })).toEqual([]);
    expect(filterInbox(items, { kind: 'TRANSFER' })).toEqual([]);
    expect(filterInbox(items, { paid: false })).toHaveLength(3);
  });
});

describe('goal items (spec 168 FR 21)', () => {
  const transfer = build({
    accountId: 'origin',
    amount: 30000,
    kind: FinanceInboxKind.TRANSFER,
    toAccountId: 'savings',
  });
  const contribution = build({
    accountId: null,
    amount: 20000,
    assetId: 'asset-1',
    kind: FinanceInboxKind.CONTRIBUTION,
  });

  it('SHOULD keep a transfer outside the totals, out of the origin and counting in the balance', () => {
    const [item] = toProjectionItems([transfer], '2026-12-17');

    expect(item).toMatchObject({
      countsInBalance: true,
      outsideTotals: true,
      signed: -30000,
      toAccountId: 'savings',
    });
  });

  it('SHOULD count a transfer without origin in the destination and a contribution without origin nowhere', () => {
    const [withoutOrigin, withoutAccount] = toProjectionItems(
      [{ ...transfer, accountId: null }, contribution],
      '2026-12-17',
    );

    expect(withoutOrigin.countsInBalance).toBe(true);
    expect(withoutAccount).toMatchObject({ countsInBalance: false, outsideTotals: true });
  });

  it('SHOULD not mark expenses and incomes as outside the totals', () => {
    const [expense] = toProjectionItems([build({ amount: 100 })], '2026-12-17');

    expect(expense.outsideTotals).toBe(false);
  });

  it('SHOULD match kind=TRANSFER on transfer items only AND the account filter on the destination', () => {
    const items = toProjectionItems([transfer, contribution], '2026-12-17');

    expect(filterInbox(items, { kind: 'TRANSFER' }).map((item) => item.kind)).toEqual([
      FinanceInboxKind.TRANSFER,
    ]);
    expect(filterInbox(items, { accountIds: ['savings'] })).toHaveLength(1);
    expect(filterInbox(items, { accountIds: ['origin'] })).toHaveLength(1);
  });
});

describe('inboxShare', () => {
  it('SHOULD sum the net AND report the items without destination', () => {
    const items = toProjectionItems(
      [build({ accountId: 'a', amount: 1000 }), build({ amount: 4200 })],
      '2026-12-17',
    );

    expect(inboxShare(items)).toEqual({
      count: 2,
      net: -5200,
      withoutDestination: { amount: -4200, count: 1 },
    });
  });
});

describe('toUpcomingProjectionItem (spec 172)', () => {
  const upcoming = {
    accountId: 'account-1',
    amount: 30000,
    assetId: null,
    categoryId: null,
    date: '2027-01-01',
    description: 'Guardar para Printer',
    estimated: false,
    key: 'GOAL:goal-1:2027-01',
    kind: FinanceInboxKind.TRANSFER,
    month: '2027-01',
    originId: 'goal-1',
    owner: 'USER' as never,
    ownerId: 'user-1',
    source: 'GOAL' as const,
    toAccountId: 'account-2',
  };

  it('SHOULD map a goal TRANSFER outside the totals, keeping both accounts AND the key as id', () => {
    const item = toUpcomingProjectionItem(upcoming, '2026-12-23');

    expect(item).toMatchObject({
      countsInBalance: true,
      creditCardId: null,
      effectiveDate: '2027-01-01',
      id: 'GOAL:goal-1:2027-01',
      key: 'GOAL:goal-1:2027-01',
      outsideTotals: true,
      signed: -30000,
      sourceText: null,
      toAccountId: 'account-2',
    });
    expect(item.item).toBeUndefined();
    expect(isUpcomingProjection(item)).toBe(true);
  });

  it('SHOULD count an expense in the totals AND not in the balance without any account', () => {
    const item = toUpcomingProjectionItem(
      { ...upcoming, accountId: null, kind: FinanceInboxKind.EXPENSE, toAccountId: null },
      '2026-12-23',
    );

    expect(item.outsideTotals).toBe(false);
    expect(item.countsInBalance).toBe(false);
  });

  it('SHOULD tell a stored projection from an upcoming one', () => {
    const [stored] = toProjectionItems([build({ amount: 100 })], '2026-12-23');

    expect(isUpcomingProjection(stored)).toBe(false);
  });
});
