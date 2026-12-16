import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { TripCurrencyService } from './trip-currency.service';

function useCase() {
  return { execute: jest.fn() };
}

const mocks = {
  accounts: useCase(),
  accountsByIds: useCase(),
  assertWritable: useCase(),
  createAccount: useCase(),
  createTransaction: useCase(),
  createTransfer: useCase(),
  db: { runInTransaction: jest.fn(async (work: () => Promise<unknown>) => work()) },
  deletePlan: useCase(),
  families: useCase(),
  familyAccess: useCase(),
  findPlans: useCase(),
  fxRates: useCase(),
  getCurrency: useCase(),
  markWallet: useCase(),
  openingRate: useCase(),
  purchases: useCase(),
  setPlan: useCase(),
  unmark: useCase(),
  valuation: { figures: jest.fn() },
};
const service = new TripCurrencyService(
  mocks.getCurrency as never,
  mocks.markWallet as never,
  mocks.unmark as never,
  mocks.openingRate as never,
  mocks.setPlan as never,
  mocks.deletePlan as never,
  mocks.assertWritable as never,
  mocks.findPlans as never,
  mocks.valuation as never,
  mocks.accountsByIds as never,
  mocks.accounts as never,
  mocks.createAccount as never,
  mocks.createTransfer as never,
  mocks.createTransaction as never,
  mocks.purchases as never,
  mocks.fxRates as never,
  mocks.familyAccess as never,
  mocks.families as never,
  mocks.db as never,
);
const trip = tripFixture({ currency: 'USD', endDate: '2027-05-20', startDate: '2027-05-10' });
const wallet = {
  currency: 'USD',
  id: 'wallet-1',
  name: 'Dólares',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  status: 'ACTIVE',
  type: 'CASH',
};

function figures(overrides: Record<string, unknown> = {}) {
  return {
    accounts: new Map([['wallet-1', wallet]]),
    averages: { 'wallet-1': '5.593333' },
    balances: { 'wallet-1': 21000 },
    currency: 'USD',
    exchanges: [],
    factor: 100,
    marks: new Map([['wallet-1', { accountId: 'wallet-1' }]]),
    openings: { 'wallet-1': { amount: 0, manual: false, rate: null } },
    purchases: [
      {
        date: '2026-10-15',
        fee: 0,
        fromAccountId: 'acc-brl',
        paid: 281000,
        received: 50000,
        toAccountId: 'wallet-1',
        transferId: 't1',
        waitingAmount: false,
      },
      {
        date: '2026-11-20',
        fee: 0,
        fromAccountId: 'acc-x',
        paid: 222400,
        received: null,
        toAccountId: 'wallet-1',
        transferId: 't2',
        waitingAmount: true,
      },
    ],
    tripAverage: '5.593333',
    valuation: { purchaseTransferIds: ['t1'], walletRates: {} },
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  mocks.db.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());
  mocks.familyAccess.execute.mockResolvedValue([]);
  mocks.getCurrency.execute.mockResolvedValue({
    plan: {
      alertRate: '5.500000',
      currency: 'USD',
      targetAmount: 150000,
      tripId: trip.id,
    },
    readOnly: false,
    trip,
    wallets: [],
  });
  mocks.assertWritable.execute.mockResolvedValue({ currency: 'USD', trip });
  mocks.valuation.figures.mockResolvedValue(figures());
  mocks.fxRates.execute.mockResolvedValue([
    { currency: 'USD', date: '2026-12-16', rate: '5.710000' },
  ]);
  mocks.accountsByIds.execute.mockResolvedValue([{ id: 'acc-brl', name: 'Checking' }]);
});

describe('view', () => {
  it('SHOULD answer the plan, the average against today, the wallets and the purchases', async () => {
    const view = await service.view('user-1', trip.id, '2026-12-16');

    expect(view).toMatchObject({
      average: '5.593333',
      currency: 'USD',
      diffBp: -204,
      held: 21000,
      heldBrl: 117460,
      leftover: null,
      plan: { alertRate: '5.500000', bought: 50000, left: 100000, perMonth: 20000, target: 150000 },
      readOnly: false,
      todayRate: '5.710000',
      todayRateDate: '2026-12-16',
    });
    expect(view.wallets).toEqual([
      expect.objectContaining({ accountId: 'wallet-1', average: '5.593333', balance: 21000 }),
    ]);
    expect(view.purchases).toEqual([
      expect.objectContaining({
        fromAccountName: null,
        received: null,
        transferId: 't2',
        waitingAmount: true,
      }),
      expect.objectContaining({ fromAccountName: 'Checking', rate: '5.620000', transferId: 't1' }),
    ]);
  });

  it('SHOULD keep answering WHEN the rate read fails, with no chip figures', async () => {
    mocks.fxRates.execute.mockRejectedValue(new Error('down'));

    await expect(service.view('user-1', trip.id, '2026-12-16')).resolves.toMatchObject({
      diffBp: null,
      todayRate: null,
      todayRateDate: null,
    });
  });

  it('SHOULD show the leftover and the exchange result after the end date', async () => {
    mocks.valuation.figures.mockResolvedValue(
      figures({
        exchanges: [
          {
            brlReceived: 63000,
            fee: 0,
            foreign: 12000,
            transferId: 'x1',
            walletAccountId: 'wallet-1',
          },
        ],
      }),
    );

    await expect(service.view('user-1', trip.id, '2027-05-25')).resolves.toMatchObject({
      exchangeResult: { brl: -4120, exchanges: 1 },
      leftover: { amount: 21000 },
    });
  });

  it('SHOULD name the family of a family wallet', async () => {
    mocks.valuation.figures.mockResolvedValue(
      figures({
        accounts: new Map([['wallet-1', { ...wallet, owner: OwnerType.FAMILY, ownerId: 'fam-1' }]]),
      }),
    );
    mocks.families.execute.mockResolvedValue([{ id: 'fam-1', name: 'Casa Exemplo' }]);

    const view = await service.view('user-1', trip.id, '2026-12-16');

    expect(view.wallets[0]).toMatchObject({ owner: 'FAMILY', ownerName: 'Casa Exemplo' });
  });
});

describe('writes', () => {
  it('SHOULD register a purchase folding the fee into the amount out AND mark the wallet in one transaction', async () => {
    mocks.accountsByIds.execute.mockResolvedValue([
      { currency: 'BRL', id: 'acc-brl', name: 'Checking', status: 'ACTIVE' },
      wallet,
    ]);
    mocks.createTransfer.execute.mockResolvedValue({ id: 't9' });

    const view = await service.registerPurchase(
      'user-1',
      trip.id,
      {
        date: '2026-12-15',
        fee: 3000,
        fromAccountId: 'acc-brl',
        paid: 278000,
        received: 50000,
        walletAccountId: 'wallet-1',
      },
      '2026-12-16',
    );

    expect(mocks.db.runInTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.markWallet.execute).toHaveBeenCalledWith(
      expect.objectContaining({ account: { archived: false, currency: 'USD', id: 'wallet-1' } }),
    );
    expect(mocks.createTransfer.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        amountIn: 50000,
        amountOut: 281000,
        description: expect.stringContaining('Câmbio'),
        paid: true,
        trip: expect.objectContaining({ currency: 'USD', id: trip.id }),
      }),
    );
    expect(view.createdId).toBe('t9');
  });

  it('SHOULD refuse a purchase paid from an account that is not in R$ AND a missing account', async () => {
    mocks.accountsByIds.execute.mockResolvedValue([{ currency: 'EUR', id: 'acc-brl' }, wallet]);
    await expect(
      service.registerPurchase('user-1', trip.id, {
        date: '2026-12-15',
        fromAccountId: 'acc-brl',
        paid: 1,
        received: 1,
        walletAccountId: 'wallet-1',
      }),
    ).rejects.toMatchObject({ response: { code: 'PURCHASE_FROM_NOT_BRL' } });

    mocks.accountsByIds.execute.mockResolvedValue([]);
    await expect(
      service.registerPurchase('user-1', trip.id, {
        date: '2026-12-15',
        fromAccountId: 'acc-brl',
        paid: 1,
        received: 1,
        walletAccountId: 'wallet-1',
      }),
    ).rejects.toMatchObject({ response: { code: 'WALLET_NOT_FOUND' } });
  });

  it('SHOULD exchange back into an account in R$ only', async () => {
    mocks.accountsByIds.execute.mockResolvedValueOnce([{ currency: 'BRL', id: 'acc-brl' }]);
    mocks.createTransfer.execute.mockResolvedValue({ id: 't8' });

    const body = {
      amountOut: 12000,
      date: '2027-05-25',
      fee: 100,
      received: 63000,
      toAccountId: 'acc-brl',
      walletAccountId: 'wallet-1',
    };

    await expect(
      service.exchangeBack('user-1', trip.id, body, '2027-05-25'),
    ).resolves.toMatchObject({
      createdId: 't8',
    });
    expect(mocks.createTransfer.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        amountIn: 63000,
        amountOut: 12000,
        fee: 100,
        fromAccountId: 'wallet-1',
      }),
    );

    mocks.accountsByIds.execute.mockResolvedValueOnce([{ currency: 'USD', id: 'acc-brl' }]);
    await expect(service.exchangeBack('user-1', trip.id, body)).rejects.toMatchObject({
      response: { code: 'EXCHANGE_TO_NOT_BRL' },
    });
  });

  it('SHOULD create a CASH wallet in the trip currency and mark it in one transaction', async () => {
    mocks.createAccount.execute.mockResolvedValue({
      account: { currency: 'USD', id: 'new-wallet' },
    });

    await service.createWallet('user-1', trip.id, { name: 'Dólares', owner: 'USER' }, '2026-12-16');

    expect(mocks.createAccount.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'USD',
        name: 'Dólares',
        owner: 'USER',
        ownerId: 'user-1',
        type: 'CASH',
      }),
    );
    expect(mocks.markWallet.execute).toHaveBeenCalledWith(
      expect.objectContaining({ account: { archived: false, currency: 'USD', id: 'new-wallet' } }),
    );
    await expect(
      service.createWallet('user-1', trip.id, { name: 'Casa', owner: 'FAMILY' }),
    ).rejects.toMatchObject({ response: { code: 'WALLET_OWNER_INVALID' } });
  });

  it('SHOULD mark an account with the opening rate, set the opening rate alone, unmark, plan and delete the plan', async () => {
    mocks.accountsByIds.execute.mockResolvedValue([{ ...wallet, status: 'ARCHIVED' }]);
    await service.markWallet('user-1', trip.id, 'wallet-1', '5.40', '2026-12-16');
    expect(mocks.markWallet.execute).toHaveBeenCalledWith(
      expect.objectContaining({ account: { archived: true, currency: 'USD', id: 'wallet-1' } }),
    );
    expect(mocks.openingRate.execute).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'wallet-1', openingRate: '5.40' }),
    );

    mocks.accountsByIds.execute.mockResolvedValue([]);
    await expect(service.markWallet('user-1', trip.id, 'x', undefined)).rejects.toMatchObject({
      response: { code: 'WALLET_NOT_FOUND' },
    });

    await service.setOpeningRate('user-1', trip.id, 'wallet-1', null, '2026-12-16');
    await service.unmarkWallet('user-1', trip.id, 'wallet-1');
    await service.savePlan('user-1', trip.id, { alertRate: '5.50', target: 150000 }, '2026-12-16');
    await service.deletePlan('user-1', trip.id);
    expect(mocks.unmark.execute).toHaveBeenCalled();
    expect(mocks.setPlan.execute).toHaveBeenCalledWith(
      expect.objectContaining({ alertRate: '5.50', target: 150000 }),
    );
    expect(mocks.deletePlan.execute).toHaveBeenCalled();
  });
});

describe('count', () => {
  const body = { categoryId: 'cat-1', counted: 17500 };

  it('SHOULD record the difference as a paid trip expense', async () => {
    mocks.createTransaction.execute.mockResolvedValue({ transaction: { id: 'x1' } });

    const result = await service.count('user-1', trip.id, 'wallet-1', body, '2026-12-16');

    expect(result).toMatchObject({ difference: 3500, transactionId: 'x1' });
    expect(mocks.createTransaction.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'wallet-1',
        categoryId: 'cat-1',
        date: '2026-12-16',
        paid: true,
        type: 'EXPENSE',
        value: 3500,
      }),
    );
  });

  it('SHOULD write nothing WHEN the count equals the balance AND refuse a count above it', async () => {
    await expect(
      service.count('user-1', trip.id, 'wallet-1', { ...body, counted: 21000 }),
    ).resolves.toEqual({ difference: 0 });
    expect(mocks.createTransaction.execute).not.toHaveBeenCalled();

    await expect(
      service.count('user-1', trip.id, 'wallet-1', { ...body, counted: 30000 }),
    ).rejects.toMatchObject({ response: { code: 'COUNT_ABOVE_BALANCE' } });
  });

  it('SHOULD answer WALLET_NOT_FOUND WHEN the wallet is not readable', async () => {
    mocks.valuation.figures.mockResolvedValue(figures({ accounts: new Map() }));

    await expect(service.count('user-1', trip.id, 'wallet-1', body)).rejects.toMatchObject({
      response: { code: 'WALLET_NOT_FOUND' },
    });
  });
});

describe('family access and plan of another currency', () => {
  it('SHOULD read the families of the caller AND skip a plan stored in another currency', async () => {
    mocks.familyAccess.execute.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
    mocks.findPlans.execute.mockResolvedValue(
      new Map([['trip-1', { currency: 'EUR', targetAmount: 150000 }]]),
    );

    const before = tripFixture({ currency: 'USD', id: 'trip-1', startDate: '2027-05-10' });

    await expect(service.homeLines([], [before], '2026-12-16')).resolves.toEqual(new Map());
    await service.view('user-1', trip.id, '2026-12-16');
    expect(mocks.getCurrency.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibleOwners: [
          { owner: 'USER', ownerId: 'user-1' },
          { archived: false, owner: 'FAMILY', ownerId: 'fam-1' },
        ],
      }),
    );
  });
});

describe('candidates and home lines', () => {
  it('SHOULD list unmarked active accounts of the trip currency, purchase receivers first, then CASH', async () => {
    function make(id: string, name: string, type: string, extra = {}) {
      return {
        account: {
          currency: 'USD',
          id,
          name,
          owner: OwnerType.USER,
          status: 'ACTIVE',
          type,
          ...extra,
        },
        balance: 100,
      };
    }

    mocks.accounts.execute.mockResolvedValue([
      make('a-bank', 'Banco', 'CHECKING'),
      make('a-cash', 'Cash', 'CASH'),
      make('a-recv', 'Recebeu', 'CHECKING'),
      make('wallet-1', 'Marcada', 'CASH'),
      make('a-old', 'Arquivada', 'CASH', { status: 'ARCHIVED' }),
      make('a-eur', 'Euro', 'CASH', { currency: 'EUR' }),
    ]);
    mocks.purchases.execute.mockResolvedValue([{ toAccountId: 'a-recv' }]);

    const result = await service.candidates('user-1', trip.id, '2026-12-16');

    expect(result.accounts.map((account) => account.id)).toEqual(['a-recv', 'a-cash', 'a-bank']);
    expect(result.accounts[0].receivedTripPurchase).toBe(true);
  });

  it('SHOULD give the Home line only for a BEFORE trip with a plan that has something left', async () => {
    const before = tripFixture({ currency: 'USD', id: 'trip-1', startDate: '2027-05-10' });
    const without = tripFixture({ currency: null, id: 'trip-2' });

    mocks.findPlans.execute.mockResolvedValue(
      new Map([['trip-1', { currency: 'USD', targetAmount: 150000 }]]),
    );

    const lines = await service.homeLines([], [before, without], '2026-12-16');

    expect(lines.get('trip-1')).toEqual({ currency: 'USD', left: 100000, todayRate: '5.710000' });
    expect(lines.has('trip-2')).toBe(false);
    await expect(service.homeLines([], [without], '2026-12-16')).resolves.toEqual(new Map());
  });
});
