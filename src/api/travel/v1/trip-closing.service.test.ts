import { TripClosingService } from '@api/travel/v1/trip-closing.service';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

const mocks = {
  base: { execute: jest.fn() },
  bookings: { list: jest.fn() },
  budget: { get: jest.fn() },
  estimated: { execute: jest.fn() },
  families: { execute: jest.fn() },
  fx: { execute: jest.fn() },
  goal: { get: jest.fn() },
  iof: { execute: jest.fn() },
  keep: { execute: jest.fn() },
  preference: { execute: jest.fn() },
  rows: { execute: jest.fn() },
  settlements: { homeLines: jest.fn() },
  sync: { execute: jest.fn() },
  unpaid: { execute: jest.fn() },
  wallets: { figures: jest.fn(), valuationOf: jest.fn() },
};
const setup = new TripClosingService(
  mocks.base as never,
  mocks.keep as never,
  mocks.preference as never,
  mocks.sync as never,
  mocks.estimated as never,
  mocks.unpaid as never,
  mocks.iof as never,
  mocks.rows as never,
  mocks.fx as never,
  mocks.bookings as never,
  mocks.budget as never,
  mocks.goal as never,
  mocks.settlements as never,
  mocks.wallets as never,
  mocks.families as never,
);
const trip = {
  ...tripFixture({ currency: 'EUR', status: TripStatus.IN_PROGRESS }),
  closingAvailable: true,
  readOnly: false,
};

function figures() {
  return {
    accounts: new Map([['w1', { name: 'Euros' }]]),
    averages: { w1: '6.200000' },
    balances: { w1: 8500, w2: 0 },
    exchanges: [],
    factor: 100,
    marks: new Map([
      ['w1', {}],
      ['w2', {}],
    ]),
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  mocks.families.execute.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  mocks.base.execute.mockResolvedValue({
    iofBp: 350,
    readOnly: false,
    trip,
    wallets: [],
  });
  mocks.estimated.execute.mockResolvedValue({
    anyCount: 3,
    count: 2,
    estimatedBrl: 12400,
    groups: [
      {
        count: 2,
        estimatedBrl: 12400,
        key: 'CARD:c:2027-03',
        kind: 'CARD',
        name: 'Visa',
        rows: [],
      },
    ],
    others: [{ count: 1, userId: 'u2' }],
    othersCount: 1,
  });
  mocks.unpaid.execute.mockResolvedValue([
    { date: '2027-03-01', description: 'Tax', id: 'tx1', value: 900 },
  ]);
  mocks.iof.execute.mockResolvedValue(3184);
  mocks.bookings.list.mockResolvedValue({
    items: [
      {
        id: 'b1',
        payments: { leftToPay: 42000 },
        status: 'BOOKED',
        title: 'Car',
        total: { currency: 'BRL' },
      },
      { id: 'b2', payments: { leftToPay: 900 }, status: 'CANCELLED', title: 'Old' },
    ],
  });
  mocks.settlements.homeLines.mockResolvedValue([
    { amount: 138000, debtorName: 'Costa', householdOwes: false, moreCount: 0 },
  ]);
  mocks.wallets.figures.mockResolvedValue(figures());
  mocks.wallets.valuationOf.mockResolvedValue(undefined);
  mocks.budget.get.mockResolvedValue({
    budget: { total: { amount: 2600000, state: 'WARNING', usedBp: 9562 } },
  });
  mocks.goal.get.mockResolvedValue({ goal: { percentBp: 10000, state: 'FINISHED' } });
  mocks.rows.execute.mockResolvedValue({ approx: { approxBrl: 2486000, estimatedCount: 3 } });
  mocks.sync.execute.mockResolvedValue(null);
});

describe('view', () => {
  it('SHOULD aggregate the five pending kinds AND the summary', async () => {
    const view = await setup.view('user-1', 'trip-1', '2027-03-10');

    expect(view).toMatchObject({
      available: true,
      bookingsLeftToPay: { count: 1, first: { bookingId: 'b1', leftToPay: 42000 } },
      closedAt: null,
      estimated: { count: 2, othersCount: 1 },
      leftovers: [{ accountId: 'w1', amount: 8500, brl: 52700, name: 'Euros' }],
      pendingTotal: 5,
      settlements: { pending: true, summary: { debtorName: 'Costa' } },
      summary: { iofPaid: 3184, totalBrl: 2486000 },
      unpaid: { count: 1, first: { transactionId: 'tx1' } },
    });
    expect(view.estimated.groups[0]).not.toHaveProperty('rows');
    expect(mocks.sync.execute).toHaveBeenCalledWith({
      pendingTotal: 5,
      status: TripStatus.IN_PROGRESS,
      tripId: trip.id,
    });
  });

  it('SHOULD leave a part null when it fails AND skip a kept or empty leftover', async () => {
    mocks.bookings.list.mockRejectedValue(new Error('x'));
    mocks.settlements.homeLines.mockRejectedValue(new Error('x'));
    mocks.wallets.figures.mockRejectedValue(new Error('x'));
    mocks.budget.get.mockRejectedValue(new Error('x'));
    mocks.goal.get.mockResolvedValue({ goal: null });
    mocks.rows.execute.mockRejectedValue(new Error('x'));

    const view = await setup.view('user-1', 'trip-1', '2027-03-10');

    expect(view).toMatchObject({
      bookingsLeftToPay: null,
      leftovers: [],
      settlements: null,
      summary: { budget: null, savingsGoal: null, totalBrl: null },
    });

    mocks.wallets.figures.mockResolvedValue(figures());
    mocks.base.execute.mockResolvedValue({
      iofBp: 350,
      readOnly: true,
      trip: { ...trip, closedAt: new Date('2027-03-11T00:00:00Z') },
      wallets: [{ accountId: 'w1', leftoverKeptAt: new Date() }],
    });

    const readOnly = await setup.view('user-1', 'trip-1', '2027-03-10');

    expect(readOnly.leftovers).toEqual([]);
    expect(readOnly.closedAt).toBe('2027-03-11T00:00:00.000Z');
  });
});

describe('group', () => {
  it('SHOULD list the writable rows with the average rate of the estimates', async () => {
    mocks.estimated.execute.mockResolvedValue({
      anyCount: 1,
      count: 1,
      estimatedBrl: 6200,
      groups: [
        {
          count: 1,
          estimatedBrl: 6200,
          key: 'CARD:c:2027-03',
          kind: 'CARD',
          name: 'Visa',
          rows: [
            {
              date: '2027-03-01',
              description: 'Dinner',
              fxRate: '6.200000',
              id: 'r1',
              invoicePaid: false,
              originalAmount: 1000,
              originalCurrency: 'EUR',
              value: 6200,
            },
          ],
        },
      ],
      others: [],
      othersCount: 0,
    });

    const result = await setup.group('user-1', 'trip-1', 'CARD:c:2027-03', '2027-03-10');

    expect(result).toMatchObject({
      averageRate: '6.200000',
      group: { key: 'CARD:c:2027-03' },
      iofBp: 350,
      rows: [{ id: 'r1', value: 6200 }],
    });
    expect(result.group).not.toHaveProperty('rows');
  });

  it('SHOULD answer an empty group for an unknown key', async () => {
    const result = await setup.group('user-1', 'trip-1', 'ACCOUNT:x', '2027-03-10');

    expect(result).toMatchObject({ averageRate: null, rows: [] });
  });
});

describe('writes and the pending total', () => {
  it('SHOULD keep a leftover AND answer the fresh view', async () => {
    const view = await setup.setLeftoverKept('user-1', 'trip-1', 'w1', true, '2027-03-10');

    expect(mocks.keep.execute).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'w1', id: 'trip-1', kept: true, userId: 'user-1' }),
    );
    expect(view.available).toBe(true);
  });

  it('SHOULD store the IOF preference', async () => {
    await setup.setPreference('user-1', 438);

    expect(mocks.preference.execute).toHaveBeenCalledWith({ iofBp: 438, userId: 'user-1' });
  });

  it('SHOULD give the pending total, or null when the closing is not available', async () => {
    const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

    expect(await setup.pendingTotal('user-1', owners, 'trip-1', '2027-03-10')).toBe(5);

    mocks.base.execute.mockRejectedValue(new Error('not available'));

    expect(await setup.pendingTotal('user-1', owners, 'trip-1', '2027-03-10')).toBeNull();
  });
});

describe('defaults and sparse data', () => {
  it('SHOULD default the day AND name an unknown member and a leftover without a wallet name', async () => {
    mocks.base.execute.mockResolvedValue({
      iofBp: 350,
      readOnly: false,
      trip: { ...trip, currency: undefined, travelers: [] },
      wallets: [],
    });
    mocks.wallets.figures.mockResolvedValue({
      ...figures(),
      accounts: new Map(),
      averages: {},
    });
    mocks.bookings.list.mockResolvedValue({});
    mocks.settlements.homeLines.mockResolvedValue([]);
    mocks.estimated.execute.mockResolvedValue({
      anyCount: 1,
      count: 0,
      estimatedBrl: 0,
      groups: [],
      others: [{ count: 1, userId: 'ghost' }],
      othersCount: 1,
    });

    const view = await setup.view('user-1', 'trip-1');

    expect(view.estimated.others[0].name).toBe('');
    expect(view.leftovers[0]).toMatchObject({ brl: 0, currency: '', name: '' });
    expect(view.bookingsLeftToPay).toEqual({ count: 0, first: null });
    expect(view.settlements).toEqual({ pending: false, summary: null });
  });

  it('SHOULD default the day of the group and of the leftover write', async () => {
    await setup.group('user-1', 'trip-1', 'ACCOUNT:x');
    await setup.setLeftoverKept('user-1', 'trip-1', 'w1', false);

    expect(mocks.base.execute).toHaveBeenCalledWith(
      expect.objectContaining({ today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }),
    );
  });

  it('SHOULD answer a group of rows without original amounts with no average rate', async () => {
    mocks.estimated.execute.mockResolvedValue({
      anyCount: 1,
      count: 1,
      estimatedBrl: 900,
      groups: [
        {
          count: 1,
          estimatedBrl: 900,
          key: 'ACCOUNT:a',
          kind: 'ACCOUNT',
          name: 'Checking',
          rows: [
            {
              date: '2027-03-01',
              description: 'Taxi',
              fxRate: null,
              id: 'r1',
              invoicePaid: false,
              originalAmount: null,
              originalCurrency: null,
              value: 900,
            },
          ],
        },
      ],
      others: [],
      othersCount: 0,
    });

    expect(
      (await setup.group('user-1', 'trip-1', 'ACCOUNT:a', '2027-03-10')).averageRate,
    ).toBeNull();
  });
});
