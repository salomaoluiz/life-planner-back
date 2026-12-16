import { TripGroupType, TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { buildTripExpenseItems, cursorOf, pageTripExpenseItems } from './index';

function row(overrides: Partial<TripRow>): TripRow {
  return {
    accountId: null,
    accountName: null,
    amountEstimated: false,
    bookingId: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#112233',
    categoryId: 'cat-1',
    categoryName: 'Food',
    createdAt: new Date('2027-01-01T00:00:00Z'),
    creditCardId: null,
    currency: 'BRL',
    date: '2027-03-10',
    description: 'Dinner',
    id: 'row-1',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    local: null,
    occurrenceNumber: null,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    paid: null,
    projected: false,
    recurrenceId: null,
    splitDescription: null,
    splitId: null,
    systemKey: null,
    transferDescription: null,
    transferId: null,
    type: TransactionType.EXPENSE,
    value: 1000,
    ...overrides,
  };
}

describe('buildTripExpenseItems (spec 144 rules 16, 18, 19)', () => {
  it('SHOULD make one item per row with its group, source and installment position', () => {
    const items = buildTripExpenseItems([
      row({
        cardTitle: 'Visa',
        installmentCount: 10,
        installmentNumber: 3,
        installmentPlanId: 'plan-1',
      }),
      row({ accountName: 'Wallet', id: 'row-2', occurrenceNumber: 4, recurrenceId: 's1' }),
      row({ id: 'row-3', projected: true }),
    ]);

    expect(items.find((item) => item.id === 'row-1')).toMatchObject({
      groupId: 'plan-1',
      groupType: TripGroupType.INSTALLMENT_PLAN,
      installment: { count: 10, number: 3 },
      kind: 'EXPENSE',
      sourceName: 'Visa',
    });
    expect(items.find((item) => item.id === 'row-2')).toMatchObject({
      groupType: TripGroupType.RECURRENCE,
      occurrence: { number: 4 },
      sourceName: 'Wallet',
    });
    expect(items.find((item) => item.id === 'row-3')).toMatchObject({
      groupId: 'row-3',
      groupType: TripGroupType.SINGLE,
      projected: true,
    });
  });

  it('SHOULD list a transfer once, by its out side, outside the total', () => {
    const items = buildTripExpenseItems([
      row({
        id: 'out',
        systemKey: SystemCategoryKey.TRANSFER_OUT,
        transferDescription: 'Buy euros',
        transferId: 't1',
        value: 360000,
      }),
      row({ id: 'in', systemKey: SystemCategoryKey.TRANSFER_IN, transferId: 't1' }),
      row({ id: 'fee', systemKey: SystemCategoryKey.TRANSFER_FEE, transferId: 't1' }),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      description: 'Buy euros',
      groupType: TripGroupType.TRANSFER,
      kind: 'TRANSFER',
      outsideTotal: true,
      value: 360000,
    });
  });

  it('SHOULD list a split once with the header description AND the net of its parts', () => {
    const items = buildTripExpenseItems([
      row({ id: 'p1', splitDescription: 'Market', splitId: 's1', value: 700 }),
      row({ id: 'p2', splitDescription: 'Market', splitId: 's1', value: 400 }),
      row({
        id: 'p3',
        splitDescription: 'Market',
        splitId: 's1',
        type: TransactionType.INCOME,
        value: 100,
      }),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      description: 'Market',
      groupId: 's1',
      groupType: TripGroupType.SPLIT,
      id: 's1',
      kind: 'EXPENSE',
      value: 1000,
    });
  });

  it('SHOULD turn a split with a negative net into an income', () => {
    const [item] = buildTripExpenseItems([
      row({ id: 'p1', splitId: 's1', type: TransactionType.INCOME, value: 500 }),
    ]);

    expect(item).toMatchObject({ kind: 'INCOME', value: 500 });
  });

  it('SHOULD sort by date descending, then id descending', () => {
    const items = buildTripExpenseItems([
      row({ date: '2027-03-01', id: 'a' }),
      row({ date: '2027-03-09', id: 'b' }),
      row({ date: '2027-03-09', id: 'c' }),
    ]);

    expect(items.map((item) => item.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('pageTripExpenseItems', () => {
  const items = buildTripExpenseItems(
    Array.from({ length: 5 }, (_, index) =>
      row({ date: `2027-03-0${index + 1}`, id: `r${index}` }),
    ),
  );

  it('SHOULD cut a page AND hand the cursor of its last item', () => {
    const first = pageTripExpenseItems(items, undefined, 2);

    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBe(cursorOf(first.items[1]));

    const second = pageTripExpenseItems(items, first.nextCursor as string, 2);
    const last = pageTripExpenseItems(items, second.nextCursor as string, 2);

    expect(second.items.map((item) => item.id)).toEqual(['r2', 'r1']);
    expect(last.items.map((item) => item.id)).toEqual(['r0']);
    expect(last.nextCursor).toBeNull();
  });

  it('SHOULD answer an empty page for no items', () => {
    expect(pageTripExpenseItems([])).toEqual({ items: [], nextCursor: null });
  });
});
