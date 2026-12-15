import { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { toItemOutput, toSplitOutput, TripSplitService } from '@api/travel/v1/trip-split.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAllowedBudgetCategoriesUseCase } from '@finance/application/use-case/GetAllowedBudgetCategoriesUseCase';
import { GetTripShareTargetsUseCase } from '@finance/application/use-case/GetTripShareTargetsUseCase';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { BulkTripSharesUseCase } from '@travel/application/use-case/BulkTripSharesUseCase';
import { CreateGuestExpenseUseCase } from '@travel/application/use-case/CreateGuestExpenseUseCase';
import { DeleteGuestExpenseUseCase } from '@travel/application/use-case/DeleteGuestExpenseUseCase';
import { DeleteTripShareUseCase } from '@travel/application/use-case/DeleteTripShareUseCase';
import { GetGuestExpenseUseCase } from '@travel/application/use-case/GetGuestExpenseUseCase';
import { GetTripSplitUseCase } from '@travel/application/use-case/GetTripSplitUseCase';
import { SetTripShareUseCase } from '@travel/application/use-case/SetTripShareUseCase';
import { SetTripSplitGroupsUseCase } from '@travel/application/use-case/SetTripSplitGroupsUseCase';
import { SetTripSplitSettingsUseCase } from '@travel/application/use-case/SetTripSplitSettingsUseCase';
import { UpdateGuestExpenseUseCase } from '@travel/application/use-case/UpdateGuestExpenseUseCase';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { buildSplitView } from '@travel/domain/service/TripSplitView';

const spies = {
  allowed: jest.fn(),
  assert: jest.fn(),
  bulk: jest.fn(),
  createGuest: jest.fn(),
  deleteGuest: jest.fn(),
  deleteShare: jest.fn(),
  families: jest.fn(),
  fxDate: jest.fn(),
  fxRates: jest.fn(),
  getGuest: jest.fn(),
  getSplit: jest.fn(),
  groups: jest.fn(),
  setShare: jest.fn(),
  settings: jest.fn(),
  targets: jest.fn(),
  updateGuest: jest.fn(),
};
const groups = [
  { key: 'HOUSEHOLD', name: null, travelerIds: ['tr-1'] },
  { key: 'TRAVELER:tr-2', name: null, travelerIds: ['tr-2'] },
];
const finance = {
  blocked: [],
  missingRate: [],
  targets: [
    {
      amountBrl: 10000,
      categoryId: 'cat',
      date: '2027-04-13',
      description: 'Dinner',
      estimated: false,
      id: 'tx-1',
      kind: 'TRANSACTION',
      owner: 'USER',
      ownerId: 'user-1',
      projected: false,
    },
    {
      amountBrl: 5000,
      categoryId: null,
      date: '2027-04-12',
      description: 'Taxi',
      estimated: false,
      id: 'tx-2',
      kind: 'TRANSACTION',
      owner: 'USER',
      ownerId: 'user-1',
      projected: false,
    },
  ],
};
let setup: TripSplitService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}
function splitResult(view = viewOf()) {
  return {
    context: { available: true, groups, settings: { defaultRule: 'EQUAL_ALL', enabled: true } },
    missingRate: [],
    settlement: null,
    view,
  };
}
function viewOf(shares: unknown[] = [], guestExpenses: unknown[] = []) {
  return buildSplitView({
    groups,
    guestExpenses: guestExpenses as never,
    positions: new Map([
      ['tr-1', 0],
      ['tr-2', 1],
    ]),
    shares: shares as never,
    targets: finance.targets.map((target) => ({ ...target, kind: 'TRANSACTION' as never })),
  });
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: false, familyId: 'fam-1' }]);
  spies.assert.mockResolvedValue(tripFixture());
  spies.targets.mockResolvedValue(finance);
  spies.getSplit.mockResolvedValue(splitResult());

  const module = await Test.createTestingModule({
    providers: [
      TripSplitService,
      provide(GetUserFamilyAccessUseCase, spies.families),
      provide(AssertTripLinkableUseCase, spies.assert),
      provide(GetTripShareTargetsUseCase, spies.targets),
      provide(GetFxRatesOnOrBeforeUseCase, spies.fxRates),
      provide(GetFxRateForDateUseCase, spies.fxDate),
      provide(GetAllowedBudgetCategoriesUseCase, spies.allowed),
      provide(GetTripSplitUseCase, spies.getSplit),
      provide(SetTripSplitSettingsUseCase, spies.settings),
      provide(SetTripSplitGroupsUseCase, spies.groups),
      provide(SetTripShareUseCase, spies.setShare),
      provide(DeleteTripShareUseCase, spies.deleteShare),
      provide(BulkTripSharesUseCase, spies.bulk),
      provide(CreateGuestExpenseUseCase, spies.createGuest),
      provide(UpdateGuestExpenseUseCase, spies.updateGuest),
      provide(DeleteGuestExpenseUseCase, spies.deleteGuest),
      provide(GetGuestExpenseUseCase, spies.getGuest),
    ],
  }).compile();

  setup = module.get(TripSplitService);
});

describe('get', () => {
  it('SHOULD hand the finance targets to the use case WITHOUT the owner fields AND shape the answer', async () => {
    const result = await setup.get('user-1', 'trip-1', false);

    expect(spies.getSplit.mock.calls[0][0].targets[0]).not.toHaveProperty('owner');
    expect(result).toEqual(
      expect.objectContaining({
        available: true,
        enabled: true,
        groups: [
          expect.objectContaining({ key: 'HOUSEHOLD', net: 0, paid: 0 }),
          expect.objectContaining({ key: 'TRAVELER:tr-2' }),
        ],
        people: expect.any(Array),
      }),
    );
  });

  it('SHOULD leave the people out of the summary AND answer only available when the split is not', async () => {
    expect(await setup.get('user-1', 'trip-1', true)).not.toHaveProperty('people');

    spies.getSplit.mockResolvedValue({
      context: { available: false, groups: [], settings: { enabled: false } },
      missingRate: [],
      view: null,
    });

    expect(await setup.get('user-1', 'trip-1', false)).toEqual({
      available: false,
      enabled: false,
    });
  });
});

describe('items', () => {
  it('SHOULD filter by state AND page by keyset', async () => {
    const all = await setup.items('user-1', 'trip-1', { state: 'ALL' });

    expect(all.items.map((item) => item.target.id)).toEqual(['tx-1', 'tx-2']);
    expect(all.nextCursor).toBeNull();
    expect((await setup.items('user-1', 'trip-1', { state: 'UNDECIDED' })).items).toHaveLength(2);
    expect((await setup.items('user-1', 'trip-1', { state: 'OURS' })).items).toHaveLength(0);
    expect((await setup.items('user-1', 'trip-1', { state: 'GUEST' })).items).toHaveLength(0);
    expect((await setup.items('user-1', 'trip-1', { state: 'SHARED' })).items).toHaveLength(0);
  });

  it('SHOULD answer an empty page when the split is not available', async () => {
    spies.getSplit.mockResolvedValue({
      context: { available: false },
      missingRate: [],
      view: null,
    });

    await expect(setup.items('user-1', 'trip-1', { state: 'ALL' })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('SHOULD continue after the cursor', async () => {
    const page = await setup.items('user-1', 'trip-1', { cursor: '2027-04-13|tx-1', state: 'ALL' });

    expect(page.items.map((item) => item.target.id)).toEqual(['tx-2']);
  });
});

describe('writes', () => {
  it('SHOULD return the item and the share id after a share', async () => {
    spies.setShare.mockResolvedValue({ id: 'share-1' });

    const result = await setup.setShare('user-1', 'trip-1', {
      mode: 'EQUAL',
      people: [{ travelerId: 'tr-1' }, { amount: 5, travelerId: 'tr-2' }],
      state: 'SHARED',
      target: { id: 'tx-1', kind: 'TRANSACTION' },
    } as never);

    expect(result.shareId).toBe('share-1');
    expect(result.item.target.id).toBe('tx-1');
    expect(spies.setShare.mock.calls[0][0].people).toEqual([
      { amount: null, travelerId: 'tr-1', weight: null },
      { amount: 5, travelerId: 'tr-2', weight: null },
    ]);
  });

  it('SHOULD answer 404 when the item is not in the view', async () => {
    spies.setShare.mockResolvedValue({ id: 'share-1' });

    await expect(
      setup.setShare('user-1', 'trip-1', {
        state: 'OURS',
        target: { id: 'nope', kind: 'TRANSACTION' },
      } as never),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD delegate settings, groups, delete and bulk with the finance read', async () => {
    await setup.setSettings('user-1', 'trip-1', { defaultRule: 'NONE' as never, enabled: true });
    await setup.setGroups('user-1', 'trip-1', { groups: [] });
    await setup.deleteShare('user-1', 'trip-1', { id: 'tx-1', kind: 'TRANSACTION' as never });
    spies.bulk.mockResolvedValue({ changed: 2 });

    await expect(
      setup.bulk('user-1', 'trip-1', { action: 'OURS', filter: 'UNDECIDED' }),
    ).resolves.toEqual({ changed: 2 });
    expect(spies.settings).toHaveBeenCalledWith(
      expect.objectContaining({ defaultRule: 'NONE', enabled: true, userId: 'user-1' }),
    );
    expect(spies.groups).toHaveBeenCalledTimes(1);
    expect(spies.deleteShare.mock.calls[0][0].targets).toHaveLength(2);
    expect(spies.bulk.mock.calls[0][0]).toEqual(
      expect.objectContaining({ action: 'OURS', filter: 'UNDECIDED' }),
    );
  });
});

describe('guest expenses', () => {
  const guestEntity = {
    amount: 190000,
    amountBrl: 10500,
    categoryId: null,
    currency: 'USD',
    date: '2027-04-13',
    description: 'Tour',
    fxRate: '0.055263',
    fxRateSource: 'AWESOMEAPI',
    id: 'ge-1',
    notes: null,
    paidByTravelerId: 'tr-2',
    tripId: 'trip-1',
  };
  const guestShare = {
    id: 'sh',
    mode: 'EQUAL',
    people: [
      { amount: null, travelerId: 'tr-1', weight: null },
      { amount: null, travelerId: 'tr-2', weight: null },
    ],
    state: 'SHARED',
    target: { id: 'ge-1', kind: 'GUEST_EXPENSE' },
    tripId: 'trip-1',
  };
  const body = {
    amount: 190000,
    currency: 'USD',
    date: '2027-04-13',
    description: 'Tour',
    paidByTravelerId: 'tr-2',
    share: { mode: 'EQUAL', people: [{ travelerId: 'tr-1' }, { travelerId: 'tr-2' }] },
  };

  beforeEach(() => {
    spies.getSplit.mockImplementation(async () => splitResult(viewOf([guestShare], [guestEntity])));
  });

  it('SHOULD look the rate of the day up AND convert the amount to BRL', async () => {
    spies.fxDate.mockResolvedValue({ rate: '0.055263', source: 'AWESOMEAPI' });
    spies.createGuest.mockResolvedValue(guestEntity);

    const result = await setup.createGuestExpense('user-1', 'trip-1', body as never);

    expect(spies.fxDate).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD', date: '2027-04-13', userId: 'user-1' }),
    );
    expect(spies.createGuest.mock.calls[0][0].fx).toEqual({
      amountBrl: 10500,
      rate: '0.055263',
      source: 'AWESOMEAPI',
    });
    expect(result.expenseId).toBe('ge-1');
    expect(result.item.currency).toBe('USD');
  });

  it('SHOULD use the typed rate as MANUAL AND pass no rate for BRL', async () => {
    spies.createGuest.mockResolvedValue(guestEntity);

    await setup.createGuestExpense('user-1', 'trip-1', { ...body, fxRate: '0.06' } as never);
    expect(spies.createGuest.mock.calls[0][0].fx.source).toBe('MANUAL');
    expect(spies.fxDate).not.toHaveBeenCalled();

    await setup.createGuestExpense('user-1', 'trip-1', { ...body, currency: 'BRL' } as never);
    expect(spies.createGuest.mock.calls[1][0].fx).toBeNull();
  });

  it('SHOULD leave the rate empty WHEN the lookup fails so the use case asks for one', async () => {
    spies.fxDate.mockRejectedValue(new Error('no rate'));
    spies.createGuest.mockResolvedValue(guestEntity);

    await setup.createGuestExpense('user-1', 'trip-1', body as never);

    expect(spies.createGuest.mock.calls[0][0].fx).toBeNull();
  });

  it('SHOULD check the category is allowed for the trip owner', async () => {
    spies.allowed.mockResolvedValue({ allowed: ['cat-1'], refused: [] });
    spies.createGuest.mockResolvedValue(guestEntity);

    await setup.createGuestExpense('user-1', 'trip-1', {
      ...body,
      categoryId: 'cat-1',
      currency: 'BRL',
    } as never);

    expect(spies.createGuest.mock.calls[0][0].categoryAllowed).toBe(true);
  });

  it('SHOULD merge a PATCH on the stored expense AND keep the stored rate when nothing about it changed', async () => {
    spies.getGuest.mockResolvedValue({ expense: guestEntity, share: guestShare });
    spies.updateGuest.mockResolvedValue(guestEntity);

    await setup.updateGuestExpense('user-1', 'ge-1', { description: 'Winery' } as never);

    expect(spies.fxDate).not.toHaveBeenCalled();
    expect(spies.updateGuest.mock.calls[0][0].fields).toEqual(
      expect.objectContaining({
        amount: 190000,
        description: 'Winery',
        fx: { amountBrl: 10500, rate: '0.055263', source: 'AWESOMEAPI' },
        share: null,
      }),
    );
  });

  it('SHOULD look a new rate up WHEN the date changes AND send the new share', async () => {
    spies.getGuest.mockResolvedValue({ expense: guestEntity, share: guestShare });
    spies.updateGuest.mockResolvedValue(guestEntity);
    spies.fxDate.mockResolvedValue({ rate: '0.06', source: 'PTAX' });

    await setup.updateGuestExpense('user-1', 'ge-1', {
      date: '2027-04-14',
      share: { mode: 'EQUAL', people: [{ travelerId: 'tr-1' }] },
    } as never);

    expect(spies.fxDate).toHaveBeenCalledTimes(1);
    expect(spies.updateGuest.mock.calls[0][0].fields.share).toEqual({
      mode: 'EQUAL',
      people: [{ amount: null, travelerId: 'tr-1', weight: null }],
    });
  });

  it('SHOULD read AND delete a guest expense', async () => {
    spies.getGuest.mockResolvedValue({ expense: guestEntity, share: guestShare });

    await expect(setup.getGuestExpense('user-1', 'ge-1')).resolves.toEqual(
      expect.objectContaining({ expenseId: 'ge-1' }),
    );
    await setup.deleteGuestExpense('user-1', 'ge-1');
    expect(spies.deleteGuest).toHaveBeenCalledWith({
      accessibleOwners: expect.any(Array),
      id: 'ge-1',
    });
  });
});

describe('output mappers', () => {
  it('SHOULD flatten a guest item AND a finance item', () => {
    const view = viewOf([], []);

    expect(toItemOutput(view.items[0])).not.toHaveProperty('currency');
    expect(
      toSplitOutput({ ...splitResult(view), context: splitResult(view).context as never }, true),
    ).toEqual(expect.objectContaining({ available: true }));
  });
});
