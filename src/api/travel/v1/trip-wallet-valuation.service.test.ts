import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { exchangeResultOf, TripWalletValuationService } from './trip-wallet-valuation.service';

const marks = { execute: jest.fn() };
const accounts = { execute: jest.fn() };
const purchases = { execute: jest.fn() };
const values = { execute: jest.fn() };
const rates = { execute: jest.fn() };
const service = new TripWalletValuationService(
  marks as never,
  accounts as never,
  purchases as never,
  values as never,
  rates as never,
);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const trip = { currency: 'USD', id: 'trip-1', startDate: '2027-05-10' };

function transfer(overrides: Record<string, unknown>) {
  return {
    amountIn: 50000,
    amountOut: 281000,
    currencyIn: 'USD',
    currencyOut: 'BRL',
    date: '2026-10-15',
    fee: 0,
    fromAccountId: 'acc-brl',
    id: 't1',
    toAccountId: 'wallet-1',
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  marks.execute.mockResolvedValue([
    { accountId: 'wallet-1', createdAt: new Date('2026-10-01T10:00:00Z'), openingRate: null },
  ]);
  accounts.execute.mockResolvedValue([{ currency: 'USD', id: 'wallet-1' }]);
  values.execute.mockResolvedValue([
    { balances: { '2026-10-14': 0, '2026-12-16': 40000 }, id: 'wallet-1' },
  ]);
  purchases.execute.mockResolvedValue([
    transfer({}),
    transfer({ amountIn: 40000, amountOut: 222400, date: '2026-11-20', id: 't2' }),
  ]);
});

describe('TripWalletValuationService', () => {
  it('SHOULD cost no query for a trip without currency AND one read for a trip without marks', async () => {
    await expect(
      service.figures(owners, { ...trip, currency: null }, '2026-12-16'),
    ).resolves.toBeNull();
    expect(marks.execute).not.toHaveBeenCalled();

    marks.execute.mockResolvedValue([]);
    await expect(service.valuationOf(owners, trip, '2026-12-16')).resolves.toBeUndefined();
    expect(accounts.execute).not.toHaveBeenCalled();
  });

  it('SHOULD average the purchases of a wallet (5.593333) AND expose the rates and purchase transfers', async () => {
    const figures = await service.figures(owners, trip, '2026-12-16');

    expect(figures?.averages['wallet-1']).toBe('5.593333');
    expect(figures?.tripAverage).toBe('5.593333');
    expect(figures?.balances['wallet-1']).toBe(40000);
    expect(figures?.valuation).toEqual({
      purchaseTransferIds: ['t1', 't2'],
      walletRates: { 'wallet-1': '5.593333' },
    });
    expect(rates.execute).not.toHaveBeenCalled();
  });

  it('SHOULD mix the opening balance at the stored rate, or at the manual one', async () => {
    values.execute.mockResolvedValue([
      { balances: { '2026-10-14': 10000, '2026-12-16': 40000 }, id: 'wallet-1' },
    ]);
    rates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-16', rate: '5.400000' }]);

    const stored = await service.figures(owners, trip, '2026-12-16');

    expect(stored?.averages['wallet-1']).toBe('5.574000');
    expect(rates.execute).toHaveBeenCalledWith({
      needs: [{ currency: 'USD', date: '2026-12-16' }],
    });

    marks.execute.mockResolvedValue([
      {
        accountId: 'wallet-1',
        createdAt: new Date('2026-10-01T10:00:00Z'),
        openingRate: '5.000000',
      },
    ]);
    rates.execute.mockClear();

    const manual = await service.figures(owners, trip, '2026-12-16');

    expect(manual?.openings['wallet-1']).toMatchObject({ manual: true, rate: '5.000000' });
    expect(manual?.averages['wallet-1']).toBe('5.534000');
    expect(rates.execute).not.toHaveBeenCalled();
  });

  it('SHOULD drop a wallet the caller cannot read or in another currency', async () => {
    accounts.execute.mockResolvedValue([{ currency: 'EUR', id: 'wallet-1' }]);

    const figures = await service.figures(owners, trip, '2026-12-16');

    expect(figures?.accounts.size).toBe(0);
    expect(purchases.execute).not.toHaveBeenCalled();
  });

  it('SHOULD list a purchase without amount as waiting AND an exchange back with its fee', async () => {
    purchases.execute.mockResolvedValue([
      transfer({ amountIn: null, id: 't3' }),
      transfer({
        amountIn: 63000,
        amountOut: 12000,
        currencyIn: 'BRL',
        currencyOut: 'USD',
        date: '2027-05-25',
        fee: 100,
        fromAccountId: 'wallet-1',
        id: 't4',
        toAccountId: 'acc-brl',
      }),
      transfer({ currencyIn: 'USD', currencyOut: 'USD', id: 't5' }),
    ]);

    const figures = await service.figures(owners, trip, '2026-12-16');

    expect(figures?.purchases).toEqual([
      expect.objectContaining({ received: null, transferId: 't3', waitingAmount: true }),
    ]);
    expect(figures?.exchanges).toEqual([
      expect.objectContaining({ brlReceived: 63000, fee: 100, foreign: 12000, transferId: 't4' }),
    ]);
    expect(figures?.averages['wallet-1']).toBeNull();
    expect(figures?.valuation.walletRates).toEqual({});
  });

  it('SHOULD list the readable wallet ids of a trip with currency (the travel mode) at the cost of two reads', async () => {
    await expect(service.accountIdsOf(owners, { ...trip, currency: null })).resolves.toEqual([]);
    expect(marks.execute).not.toHaveBeenCalled();

    await expect(service.accountIdsOf(owners, trip)).resolves.toEqual(['wallet-1']);

    marks.execute.mockResolvedValue([]);
    await expect(service.accountIdsOf(owners, trip)).resolves.toEqual([]);
  });

  it('SHOULD reduce the exchange back result to null while nothing was exchanged', () => {
    expect(exchangeResultOf(null)).toBeNull();
    expect(exchangeResultOf({ averages: {}, exchanges: [], factor: 100 } as never)).toBeNull();
    expect(
      exchangeResultOf({
        averages: { 'wallet-1': '5.593333' },
        exchanges: [
          {
            brlReceived: 63000,
            fee: 0,
            foreign: 12000,
            transferId: 'x',
            walletAccountId: 'wallet-1',
          },
        ],
        factor: 100,
      } as never),
    ).toEqual({ brl: -4120, exchanges: 1 });
  });

  it('SHOULD open a wallet without purchase at its marking day, clamped to today, AND read the rate at the start when it is past', async () => {
    purchases.execute.mockResolvedValue([]);
    marks.execute.mockResolvedValue([
      { accountId: 'wallet-1', createdAt: new Date('2027-01-01T10:00:00Z'), openingRate: null },
    ]);
    values.execute.mockResolvedValue([{ balances: { '2026-12-16': 30000 }, id: 'wallet-1' }]);
    rates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-16', rate: '5.400000' }]);

    const figures = await service.figures(
      owners,
      { ...trip, startDate: '2026-12-01' },
      '2026-12-16',
    );

    expect(rates.execute).toHaveBeenCalledWith({
      needs: [{ currency: 'USD', date: '2026-12-01' }],
    });
    expect(figures?.openings['wallet-1']).toMatchObject({ amount: 30000, rate: '5.400000' });
    expect(figures?.averages['wallet-1']).toBe('5.400000');
  });
});
