import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { FinanceInboxKind } from '@finance/domain/enum';

import {
  effectiveDateOf,
  filterInbox,
  inboxShare,
  signedAmountOf,
  toProjectionItems,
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
