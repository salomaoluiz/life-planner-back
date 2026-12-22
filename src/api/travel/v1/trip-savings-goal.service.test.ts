import { Test } from '@nestjs/testing';

import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetAccountsSavingsValuesUseCase } from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import { GetAccountsUseCase } from '@finance/application/use-case/GetAccountsUseCase';
import { GetTransferSeriesUseCase } from '@finance/application/use-case/GetTransferSeriesUseCase';
import { GetTripPaidExpenseUseCase } from '@finance/application/use-case/GetTripPaidExpenseUseCase';
import { AccountStatus } from '@finance/domain/enum';
import { GetAssetsUseCase } from '@investment/application/use-case/GetAssetsUseCase';
import { GetAssetValuesAtUseCase } from '@investment/application/use-case/GetAssetValuesAtUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ClearTripSavingsTransferUseCase } from '@travel/application/use-case/ClearTripSavingsTransferUseCase';
import { DeleteTripSavingsGoalUseCase } from '@travel/application/use-case/DeleteTripSavingsGoalUseCase';
import { FindTripSavingsGoalsUseCase } from '@travel/application/use-case/FindTripSavingsGoalsUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { GetTripSavingsGoalUseCase } from '@travel/application/use-case/GetTripSavingsGoalUseCase';
import { SetTripSavingsGoalUseCase } from '@travel/application/use-case/SetTripSavingsGoalUseCase';
import { SetTripSavingsTransferUseCase } from '@travel/application/use-case/SetTripSavingsTransferUseCase';
import { savingsGoalFixture } from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripSavingsSourceKind } from '@travel/domain/enum';

const spies = {
  accounts: jest.fn(),
  accountsByIds: jest.fn(),
  accountValues: jest.fn(),
  assets: jest.fn(),
  assetValues: jest.fn(),
  budget: jest.fn(),
  clear: jest.fn(),
  families: jest.fn(),
  find: jest.fn(),
  fx: jest.fn(),
  get: jest.fn(),
  paid: jest.fn(),
  remove: jest.fn(),
  series: jest.fn(),
  set: jest.fn(),
  setTransfer: jest.fn(),
};
const today = '2026-12-11';
const trip = tripFixture({ id: 'trip-1', startDate: '2027-10-10' });
const goal = savingsGoalFixture({
  createdAt: new Date('2026-11-05T12:00:00Z'),
  deadline: '2027-10-09',
  followBudget: true,
  sources: [
    {
      accountId: 'acc-1',
      assetId: null,
      capAmount: null,
      id: 's1',
      kind: TripSavingsSourceKind.ACCOUNT,
      position: 0,
    },
    {
      accountId: null,
      assetId: 'ast-1',
      capAmount: null,
      id: 's2',
      kind: TripSavingsSourceKind.ASSET,
      position: 1,
    },
  ],
  targetAmount: null,
  transferRecurrenceId: 'rec-1',
});
let setup: TripSavingsGoalService;

function account(over = {}) {
  return {
    archived: false,
    balances: { '2026-10-31': 50000, '2026-11-30': 100000, [today]: 160000 },
    currency: 'BRL',
    id: 'acc-1',
    inflow: 45000,
    name: 'Trip piggy bank',
    type: 'SAVINGS',
    ...over,
  };
}
function provide(token: unknown, execute: jest.Mock) {
  return { provide: token as never, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.get.mockResolvedValue({ goal, readOnly: false, trip });
  spies.budget.mockResolvedValue({
    budget: { lines: [{ amount: 1400000 }], otherAmount: 100000 },
  });
  spies.accountValues.mockResolvedValue([account()]);
  spies.assetValues.mockResolvedValue([
    {
      archived: false,
      assetClass: 'FIXED_INCOME',
      contribution: 5000,
      id: 'ast-1',
      name: 'Trip CDB',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      valueKind: 'FIXED_INCOME_NET',
      values: { '2026-10-31': 60000, '2026-11-30': 70000, [today]: 80000 },
    },
  ]);
  spies.paid.mockResolvedValue({
    approxMissing: 0,
    paidByCutoff: { '2026-10-31': 200000, '2026-11-30': 300000, [today]: 380000 },
  });
  spies.series.mockResolvedValue({
    amount: 60000,
    currency: 'BRL',
    dayOfMonth: 5,
    endDate: '2027-10-05',
    ended: false,
    fromAccountName: 'Checking',
    id: 'rec-1',
    isTransfer: true,
    nextTransferId: 'tr-1',
    toAccountId: 'acc-1',
    toAccountName: 'Trip piggy bank',
  });
  spies.fx.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      {
        provide: TripWalletValuationService,
        useValue: {
          accountIdsOf: jest.fn().mockResolvedValue([]),
          figures: jest.fn().mockResolvedValue(null),
          valuationOf: jest.fn().mockResolvedValue(undefined),
        },
      },
      TripSavingsGoalService,
      provide(GetTripSavingsGoalUseCase, spies.get),
      provide(SetTripSavingsGoalUseCase, spies.set),
      provide(DeleteTripSavingsGoalUseCase, spies.remove),
      provide(SetTripSavingsTransferUseCase, spies.setTransfer),
      provide(ClearTripSavingsTransferUseCase, spies.clear),
      provide(FindTripSavingsGoalsUseCase, spies.find),
      provide(GetTripBudgetUseCase, spies.budget),
      provide(GetAccountsSavingsValuesUseCase, spies.accountValues),
      provide(GetAccountsByIdsUseCase, spies.accountsByIds),
      provide(GetAccountsUseCase, spies.accounts),
      provide(GetTransferSeriesUseCase, spies.series),
      provide(GetTripPaidExpenseUseCase, spies.paid),
      provide(GetAssetValuesAtUseCase, spies.assetValues),
      provide(GetAssetsUseCase, spies.assets),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fx),
      provide(GetUserFamilyAccessUseCase, spies.families),
    ],
  }).compile();

  setup = module.get(TripSavingsGoalService);
});

describe('get', () => {
  it('SHOULD answer a null goal with the read only flag', async () => {
    spies.get.mockResolvedValue({ goal: null, readOnly: true, trip });

    await expect(setup.get('user-1', 'trip-1', today)).resolves.toEqual({
      goal: null,
      readOnly: true,
    });
    expect(spies.accountValues).not.toHaveBeenCalled();
  });

  it('SHOULD follow the budget total, add paid + saved AND plan the months (spec 161 example)', async () => {
    const { goal: view } = await setup.get('user-1', 'trip-1', today);

    expect(view).toMatchObject({
      alreadyPaid: 380000,
      followBudget: true,
      left: 880000,
      monthsLeft: 11,
      perMonth: 80000,
      saved: 240000,
      state: 'ON_TRACK',
      target: 1500000,
      targetSource: 'BUDGET',
      thisMonth: 50000,
    });
    expect(view?.sources[0]).toMatchObject({
      counted: 160000,
      name: 'Trip piggy bank',
      value: 160000,
    });
    expect(view?.sources[1]).toMatchObject({ value: 80000, valueKind: 'NET_ESTIMATE' });
    expect(spies.accountValues).toHaveBeenCalledTimes(1);
    expect(spies.paid).toHaveBeenCalledTimes(1);
  });

  it('SHOULD flag the monthly transfer below the need AND hide an ended series', async () => {
    const { goal: view } = await setup.get('user-1', 'trip-1', today);

    expect(view?.transfer).toMatchObject({
      amount: 60000,
      belowNeed: true,
      fromAccountName: 'Checking',
      nextTransferId: 'tr-1',
      recurrenceId: 'rec-1',
    });

    spies.series.mockResolvedValue({ ...(await spies.series()), ended: true });

    expect((await setup.get('user-1', 'trip-1', today)).goal?.transfer).toBeNull();
  });

  it('SHOULD count a foreign account only with a stored rate AND never fail on a rate error', async () => {
    spies.accountValues.mockResolvedValue([
      account({ balances: { '2026-10-31': 0, '2026-11-30': 0, [today]: 10000 }, currency: 'USD' }),
    ]);
    spies.fx.mockResolvedValue([
      { currency: 'USD', date: today, rate: '5.00' },
      { currency: 'USD', date: '2026-11-30', rate: '5.00' },
      { currency: 'USD', date: '2026-10-31', rate: '5.00' },
    ]);

    const converted = await setup.get('user-1', 'trip-1', today);

    expect(converted.goal?.sources[0]).toMatchObject({ rateMissing: false, value: 50000 });

    spies.fx.mockRejectedValue(new Error('down'));

    const missing = await setup.get('user-1', 'trip-1', today);

    expect(missing.goal?.sources[0]).toMatchObject({ counted: 0, rateMissing: true, value: 0 });
  });

  it('SHOULD show the result at the deadline AND no plan once the trip started', async () => {
    spies.get.mockResolvedValue({ goal, readOnly: true, trip });
    spies.paid.mockResolvedValue({
      approxMissing: 0,
      paidByCutoff: { '2027-10-09': 910000, '2027-10-10': 950000 },
    });
    spies.accountValues.mockResolvedValue([
      account({ balances: { '2027-10-09': 300000, '2027-10-10': 400000 } }),
    ]);
    spies.assetValues.mockResolvedValue([
      {
        archived: false,
        assetClass: 'FIXED_INCOME',
        contribution: 0,
        id: 'ast-1',
        name: 'Trip CDB',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        valueKind: 'MANUAL',
        values: { '2027-10-09': 210000, '2027-10-10': 200000 },
      },
    ]);

    const { goal: view } = await setup.get('user-1', 'trip-1', '2027-10-10');

    expect(view).toMatchObject({
      perMonth: null,
      result: {
        alreadyPaid: 910000,
        at: '2027-10-09',
        percentBp: 9467,
        saved: 510000,
        total: 1420000,
      },
      state: 'FINISHED',
      thisMonth: null,
    });
    expect(view?.transfer?.belowNeed).toBeNull();
  });

  it('SHOULD read a fixed target and no previous month in the first month', async () => {
    spies.get.mockResolvedValue({
      goal: {
        ...goal,
        createdAt: new Date('2026-12-02T12:00:00Z'),
        followBudget: false,
        targetAmount: 1200000,
        transferRecurrenceId: null,
      },
      readOnly: false,
      trip,
    });

    const { goal: view } = await setup.get('user-1', 'trip-1', today);

    expect(view).toMatchObject({ target: 1200000, targetSource: 'FIXED', transfer: null });
    expect(spies.budget).not.toHaveBeenCalled();
    expect(Object.keys(spies.paid.mock.calls[0][0].cutoffs)).toHaveLength(1);
  });
});

describe('save / remove / transfer', () => {
  const body = {
    deadline: '2027-10-09',
    followBudget: true,
    sources: [
      { accountId: 'acc-1', capAmount: null, kind: TripSavingsSourceKind.ACCOUNT },
      { assetId: 'ast-1', capAmount: null, kind: TripSavingsSourceKind.ASSET },
    ],
    targetAmount: null,
  };

  it('SHOULD pass the owners of the sources AND whether the trip has a budget, then answer the view', async () => {
    spies.accountsByIds.mockResolvedValue([
      { id: 'acc-1', owner: OwnerType.USER, ownerId: 'user-1', status: AccountStatus.ACTIVE },
    ]);
    spies.set.mockResolvedValue({ created: true, goal, transferUnlinked: true, trip });

    const result = await setup.save('user-1', 'trip-1', body, today);

    expect(spies.set).toHaveBeenCalledWith(
      expect.objectContaining({
        hasBudget: true,
        sourceInfo: [
          expect.objectContaining({ id: 'acc-1', kind: 'ACCOUNT', owner: OwnerType.USER }),
          expect.objectContaining({ id: 'ast-1', kind: 'ASSET', ownerId: 'user-1' }),
        ],
        userId: 'user-1',
      }),
    );
    expect(result.transferUnlinked).toBe(true);
    expect(result.goal?.id).toBe(goal.id);
  });

  it('SHOULD not flag transferUnlinked WHEN the link stayed', async () => {
    spies.accountsByIds.mockResolvedValue([]);
    spies.set.mockResolvedValue({ created: false, goal, transferUnlinked: false, trip });

    expect('transferUnlinked' in (await setup.save('user-1', 'trip-1', body, today))).toBe(false);
  });

  it('SHOULD delete the goal AND unlink the transfer through the use cases', async () => {
    await setup.remove('user-1', 'trip-1');
    await setup.clearTransfer('user-1', 'trip-1');

    expect(spies.remove).toHaveBeenCalledWith(expect.objectContaining({ id: 'trip-1' }));
    expect(spies.clear).toHaveBeenCalledWith(expect.objectContaining({ id: 'trip-1' }));
  });

  it('SHOULD link the series the caller reads (or nothing) AND answer the view', async () => {
    await setup.setTransfer('user-1', 'trip-1', 'rec-1', today);

    expect(spies.setTransfer).toHaveBeenCalledWith(
      expect.objectContaining({
        recurrenceId: 'rec-1',
        series: { ended: false, isTransfer: true, toAccountId: 'acc-1' },
      }),
    );

    spies.series.mockResolvedValueOnce(undefined);
    await setup.setTransfer('user-1', 'trip-1', 'rec-2', today);

    expect(spies.setTransfer).toHaveBeenLastCalledWith(
      expect.objectContaining({ recurrenceId: 'rec-2', series: undefined }),
    );
  });
});

describe('candidates', () => {
  it('SHOULD list the active accounts of the trip owner, savings first, AND the assets with their value', async () => {
    const owned = { owner: OwnerType.USER, ownerId: 'user-1', status: AccountStatus.ACTIVE };

    spies.accounts.mockResolvedValue([
      {
        account: { ...owned, currency: 'BRL', id: 'a2', name: 'Checking', type: 'CHECKING' },
        balance: 5000,
      },
      {
        account: { ...owned, currency: 'BRL', id: 'a1', name: 'Piggy', type: 'SAVINGS' },
        balance: 9000,
      },
      {
        account: {
          ...owned,
          currency: 'BRL',
          id: 'a3',
          name: 'Old',
          status: AccountStatus.ARCHIVED,
          type: 'CHECKING',
        },
        balance: 0,
      },
    ]);
    spies.assets.mockResolvedValue([
      {
        asset: {
          assetClass: 'FIXED_INCOME',
          id: 'ast-1',
          name: 'Zeta CDB',
          owner: OwnerType.USER,
          ownerId: 'user-1',
        },
      },
      {
        asset: {
          assetClass: 'BR_STOCK',
          id: 'ast-2',
          name: 'Alpha',
          owner: OwnerType.USER,
          ownerId: 'user-1',
        },
      },
      {
        asset: {
          assetClass: 'BR_STOCK',
          id: 'ast-3',
          name: 'Other',
          owner: OwnerType.FAMILY,
          ownerId: 'fam-1',
        },
      },
    ]);
    spies.assetValues.mockResolvedValue([
      { id: 'ast-1', values: { [today]: 7000 } },
      { id: 'ast-2', values: {} },
    ]);

    const result = await setup.candidates('user-1', 'trip-1', today);

    expect(result.accounts.map((item) => item.id)).toEqual(['a1', 'a2']);
    expect(result.assets).toEqual([
      { assetClass: 'BR_STOCK', id: 'ast-2', name: 'Alpha', value: 0 },
      { assetClass: 'FIXED_INCOME', id: 'ast-1', name: 'Zeta CDB', value: 7000 },
    ]);
  });
});

describe('homeLines', () => {
  it('SHOULD give the line of an ON_TRACK goal AND skip trips without goal or a DONE goal', async () => {
    const other = tripFixture({ id: 'trip-2' });

    spies.find.mockResolvedValue(new Map([['trip-1', goal]]));

    const lines = await setup.homeLines([], [trip, other], today);

    expect([...lines.keys()]).toEqual(['trip-1']);
    expect(lines.get('trip-1')).toEqual({ percentBp: 4133, perMonth: 80000, state: 'ON_TRACK' });

    spies.paid.mockResolvedValue({
      approxMissing: 0,
      paidByCutoff: { '2026-10-31': 0, '2026-11-30': 0, [today]: 1500000 },
    });

    expect((await setup.homeLines([], [trip], today)).size).toBe(0);
  });
});

describe('goalCards (spec 168 FR 22)', () => {
  it('SHOULD give the read only card of each goal AND leave out a trip that already started', async () => {
    const started = tripFixture({ id: 'trip-3', startDate: '2026-12-01' });

    const cards = await setup.goalCards(
      [],
      [
        { goal, trip },
        { goal: savingsGoalFixture({ id: 'goal-3', tripId: 'trip-3' }), trip: started },
      ],
      today,
    );

    expect(cards).toEqual([
      {
        color: trip.color,
        deadline: '2027-10',
        icon: trip.icon,
        percentBp: 4133,
        perMonth: 80000,
        saved: expect.any(Number),
        state: 'ON_TRACK',
        target: expect.any(Number),
        tripId: 'trip-1',
        tripName: trip.name,
      },
    ]);
  });
});
