import { EstimatedRow } from '@finance/domain/entity/TripClosing';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { buildEstimatedGroups, groupKeyOf } from './index';

const CARD = {
  closingDay: 5,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  currency: 'BRL',
  dueDay: 12,
  id: 'card-1',
  limit: 500000,
  paymentDay: null,
  title: 'Visa',
};

function row(overrides: Partial<EstimatedRow>): EstimatedRow {
  return {
    accountId: null,
    accountName: null,
    card: CARD,
    date: '2027-02-20',
    description: 'Dinner',
    fxRate: '6.200000',
    id: 'row-1',
    invoiceMonth: '2027-03',
    invoicePaid: false,
    originalAmount: 1000,
    originalCurrency: 'EUR',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    userId: 'user-1',
    value: 6200,
    ...overrides,
  };
}

describe('EstimatedGroups', () => {
  const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

  it('groups by card invoice, closed first, then open, paid and accounts', () => {
    const result = buildEstimatedGroups(
      [
        row({ id: 'a', invoiceMonth: '2027-04' }),
        row({ id: 'b', invoiceMonth: '2027-03' }),
        row({ id: 'c', invoiceMonth: '2027-03', value: 100 }),
        row({ id: 'd', invoiceMonth: '2027-02', invoicePaid: true }),
        row({
          accountId: 'acc-1',
          accountName: 'Checking',
          card: null,
          id: 'e',
          invoiceMonth: null,
        }),
      ],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.groups.map((group) => [group.key, group.state])).toEqual([
      ['CARD:card-1:2027-03', 'CLOSED'],
      ['CARD:card-1:2027-04', 'OPEN'],
      ['CARD:card-1:2027-02', 'PAID'],
      ['ACCOUNT:acc-1', undefined],
    ]);
    expect(result.groups[0]).toMatchObject({
      closingDate: '2027-03-05',
      count: 2,
      dueDate: '2027-03-12',
      estimatedBrl: 6300,
    });
    expect(result.count).toBe(5);
  });

  it('counts the personal rows of other members apart, without amounts', () => {
    const result = buildEstimatedGroups(
      [row({ id: 'x', ownerId: 'user-2', userId: 'user-2' }), row({ id: 'y' })],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.others).toEqual([{ count: 1, userId: 'user-2' }]);
    expect(result.othersCount).toBe(1);
    expect(result.count).toBe(1);
  });

  it('builds keys and skips rows without card or account', () => {
    expect(groupKeyOf({ accountId: null, card: null, invoiceMonth: null })).toBeNull();
    expect(groupKeyOf({ accountId: 'a', card: null, invoiceMonth: null })).toBe('ACCOUNT:a');
    expect(
      buildEstimatedGroups(
        [row({ card: null, invoiceMonth: null })],
        owners,
        'user-1',
        '2027-03-10',
      ).groups,
    ).toEqual([]);
  });
});

describe('EstimatedGroups ordering and states', () => {
  const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

  it('SHOULD order accounts by name AND break ties by key', () => {
    const result = buildEstimatedGroups(
      [
        row({ accountId: 'b', accountName: 'Zeta', card: null, id: '1', invoiceMonth: null }),
        row({ accountId: 'a', accountName: 'Alpha', card: null, id: '2', invoiceMonth: null }),
        row({ accountId: 'c', accountName: 'Alpha', card: null, id: '3', invoiceMonth: null }),
      ],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.groups.map((group) => group.key)).toEqual([
      'ACCOUNT:a',
      'ACCOUNT:c',
      'ACCOUNT:b',
    ]);
  });

  it('SHOULD order two closed invoices by closing date AND name an account without a name', () => {
    const result = buildEstimatedGroups(
      [
        row({ id: '1', invoiceMonth: '2027-03' }),
        row({ id: '2', invoiceMonth: '2027-02' }),
        row({ accountId: 'x', accountName: null, card: null, id: '3', invoiceMonth: null }),
      ],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.groups.map((group) => group.key)).toEqual([
      'CARD:card-1:2027-02',
      'CARD:card-1:2027-03',
      'ACCOUNT:x',
    ]);
    expect(result.groups[2].name).toBe('');
  });

  it('SHOULD skip a row of an owner the user does not read', () => {
    const result = buildEstimatedGroups(
      [row({ owner: OwnerType.FAMILY, ownerId: 'fam-1' })],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.count).toBe(0);
  });
});

describe('EstimatedGroups ties', () => {
  const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

  it('SHOULD break a tie of closing dates by key AND put cards before accounts in any order', () => {
    const other = { ...CARD, id: 'card-0', title: 'Master' };
    const result = buildEstimatedGroups(
      [
        row({ accountId: 'a', accountName: 'A', card: null, id: '0', invoiceMonth: null }),
        row({ card: CARD, id: '1' }),
        row({ card: other, id: '2' }),
      ],
      owners,
      'user-1',
      '2027-03-10',
    );

    expect(result.groups.map((group) => group.key)).toEqual([
      'CARD:card-0:2027-03',
      'CARD:card-1:2027-03',
      'ACCOUNT:a',
    ]);
  });
});
