import { ForbiddenException, Type, UnprocessableEntityException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { TripSettlementService } from '@api/travel/v1/trip-settlement.service';
import { TripSplitService } from '@api/travel/v1/trip-split.service';
import { CreateSettlementRowUseCase } from '@finance/application/use-case/CreateSettlementRowUseCase';
import { DeleteSettlementRowUseCase } from '@finance/application/use-case/DeleteSettlementRowUseCase';
import { FindSettlementLinkCandidatesUseCase } from '@finance/application/use-case/FindSettlementLinkCandidatesUseCase';
import { FindSettlementRowsUseCase } from '@finance/application/use-case/FindSettlementRowsUseCase';
import { LinkSettlementRowUseCase } from '@finance/application/use-case/LinkSettlementRowUseCase';
import { ReleaseSettlementRowUseCase } from '@finance/application/use-case/ReleaseSettlementRowUseCase';
import { UpdateSettlementRowUseCase } from '@finance/application/use-case/UpdateSettlementRowUseCase';
import { GetFxRateForDateUseCase } from '@investment/application/use-case/GetFxRateForDateUseCase';
import { AssertTripLinkableUseCase } from '@travel/application/use-case/AssertTripLinkableUseCase';
import { CreateTripSettlementUseCase } from '@travel/application/use-case/CreateTripSettlementUseCase';
import { DeleteTripSettlementUseCase } from '@travel/application/use-case/DeleteTripSettlementUseCase';
import { GetTripSettlementUseCase } from '@travel/application/use-case/GetTripSettlementUseCase';
import { ListTripSettlementsUseCase } from '@travel/application/use-case/ListTripSettlementsUseCase';
import { ReleaseTripSettlementRowsUseCase } from '@travel/application/use-case/ReleaseTripSettlementRowsUseCase';
import { ResolveTripSettlementUseCase } from '@travel/application/use-case/ResolveTripSettlementUseCase';
import { UpdateTripSettlementUseCase } from '@travel/application/use-case/UpdateTripSettlementUseCase';
import { WaiveTripDebtUseCase } from '@travel/application/use-case/WaiveTripDebtUseCase';
import { settlementFixture } from '@travel/domain/entity/mocks/settlement.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

const spies = {
  assert: jest.fn(),
  candidates: jest.fn(),
  create: jest.fn(),
  createRow: jest.fn(),
  delete: jest.fn(),
  deleteRow: jest.fn(),
  finance: jest.fn(),
  fx: jest.fn(),
  get: jest.fn(),
  link: jest.fn(),
  list: jest.fn(),
  read: jest.fn(),
  release: jest.fn(),
  releaseRows: jest.fn(),
  resolve: jest.fn(),
  rows: jest.fn(),
  update: jest.fn(),
  updateRow: jest.fn(),
  waive: jest.fn(),
};
const owners = [{ owner: 'USER', ownerId: 'user-1' }];
const groups = [
  { key: 'HOUSEHOLD', name: null, travelerIds: ['tr-1'] },
  { key: 'TRAVELER:tr-2', name: null, travelerIds: ['tr-2'] },
];
const context = { groups, settings: { enabled: true }, trip: tripFixture() };
const splitResult = {
  context,
  missingRate: [],
  settlement: {
    groups: [
      { key: 'HOUSEHOLD', net: 100, paidOut: 0, received: 0, settled: false, splitNet: 100 },
      { key: 'TRAVELER:tr-2', net: -100, paidOut: 0, received: 0, settled: false, splitNet: -100 },
    ],
    summary: {
      allSettled: false,
      count: 0,
      last: null,
      leftToSettle: 100,
      paid: 0,
      received: 0,
      suggestion: [],
    },
  },
  view: null,
};
const resolved = {
  context,
  from: { household: false, travelerIds: ['tr-2'] },
  household: 'TO',
  to: { household: true, travelerIds: ['tr-1'] },
};
const created = settlementFixture({
  from: { household: false, travelerIds: ['tr-2'] },
  to: { household: true, travelerIds: ['tr-1'] },
});
const body = {
  amount: 50000,
  currency: 'BRL',
  date: '2027-03-22',
  financeMode: TripSettlementFinanceMode.NONE,
  from: 'TRAVELER:tr-2',
  kind: TripSettlementKind.PAYMENT,
  to: 'HOUSEHOLD',
};
let setup: TripSettlementService;

function provide(token: Type, execute: jest.Mock) {
  return { provide: token, useValue: { execute } };
}

beforeEach(async () => {
  jest.resetAllMocks();
  spies.resolve.mockResolvedValue(resolved);
  spies.create.mockResolvedValue(created);
  spies.update.mockResolvedValue(created);
  spies.read.mockResolvedValue(splitResult);
  spies.rows.mockResolvedValue([]);
  spies.assert.mockResolvedValue(tripFixture());
  spies.finance.mockResolvedValue({ blocked: [], missingRate: [], targets: [] });

  const module = await Test.createTestingModule({
    providers: [
      TripSettlementService,
      {
        provide: TripSplitService,
        useValue: {
          finance: spies.finance,
          getAccessibleOwners: jest.fn().mockResolvedValue(owners),
          read: spies.read,
        },
      },
      provide(AssertTripLinkableUseCase, spies.assert),
      provide(GetFxRateForDateUseCase, spies.fx),
      provide(ResolveTripSettlementUseCase, spies.resolve),
      provide(CreateTripSettlementUseCase, spies.create),
      provide(UpdateTripSettlementUseCase, spies.update),
      provide(DeleteTripSettlementUseCase, spies.delete),
      provide(GetTripSettlementUseCase, spies.get),
      provide(ListTripSettlementsUseCase, spies.list),
      provide(WaiveTripDebtUseCase, spies.waive),
      provide(ReleaseTripSettlementRowsUseCase, spies.releaseRows),
      provide(CreateSettlementRowUseCase, spies.createRow),
      provide(LinkSettlementRowUseCase, spies.link),
      provide(UpdateSettlementRowUseCase, spies.updateRow),
      provide(ReleaseSettlementRowUseCase, spies.release),
      provide(DeleteSettlementRowUseCase, spies.deleteRow),
      provide(FindSettlementRowsUseCase, spies.rows),
      provide(FindSettlementLinkCandidatesUseCase, spies.candidates),
    ],
  }).compile();

  setup = module.get(TripSettlementService);
});

describe('create', () => {
  it('SHOULD record a trip only payment AND answer the item with the split summary', async () => {
    const result = await setup.create('user-1', 'trip-1', body as never, 'en');

    expect(spies.createRow).not.toHaveBeenCalled();
    expect(spies.create.mock.calls[0][0].input).toEqual(
      expect.objectContaining({
        amount: 50000,
        amountBrl: 50000,
        fxRate: null,
        transactionId: null,
      }),
    );
    expect(result.items[0]).toMatchObject({
      canEdit: true,
      from: 'TRAVELER:tr-2',
      to: 'HOUSEHOLD',
    });
    expect(result.split).toMatchObject({ available: false });
  });

  it('SHOULD create the finance row in the settlement language WHEN the mode is CREATE', async () => {
    spies.createRow.mockResolvedValue({
      accountId: 'a',
      accountName: 'Checking',
      transactionId: 'row-1',
    });

    await setup.create(
      'user-1',
      'trip-1',
      { ...body, accountId: 'a', financeMode: TripSettlementFinanceMode.CREATE } as never,
      'pt',
    );

    expect(spies.createRow.mock.calls[0][0]).toMatchObject({
      description: 'Acerto · Guest One',
      direction: 'IN',
      value: 50000,
    });
    expect(spies.create.mock.calls[0][0].input).toMatchObject({ transactionId: 'row-1' });
  });

  it('SHOULD refuse CREATE without an account', async () => {
    await expect(
      setup.create(
        'user-1',
        'trip-1',
        { ...body, financeMode: TripSettlementFinanceMode.CREATE } as never,
        'en',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD take the amount AND the date from the linked row', async () => {
    spies.link.mockResolvedValue({
      accountId: 'a',
      accountName: 'Checking',
      date: '2027-03-20',
      previousCategoryId: 'cat-1',
      transactionId: 'row-9',
      value: 44000,
    });

    await setup.create(
      'user-1',
      'trip-1',
      {
        ...body,
        amount: undefined,
        date: undefined,
        financeMode: TripSettlementFinanceMode.LINK,
        transactionId: 'row-9',
      } as never,
      'en',
    );

    expect(spies.create.mock.calls[0][0].input).toMatchObject({
      amount: 44000,
      date: '2027-03-20',
      linkedPreviousCategoryId: 'cat-1',
      transactionId: 'row-9',
    });
  });

  it('SHOULD refuse LINK without a transaction', async () => {
    await expect(
      setup.create(
        'user-1',
        'trip-1',
        { ...body, financeMode: TripSettlementFinanceMode.LINK } as never,
        'en',
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('SHOULD convert a USD settlement with the rate of the day', async () => {
    spies.fx.mockResolvedValue({ rate: '5.00', source: 'PTAX' });

    await setup.create(
      'user-1',
      'trip-1',
      { ...body, amount: 2500, currency: 'USD' } as never,
      'en',
    );

    expect(spies.create.mock.calls[0][0].input).toMatchObject({
      amount: 2500,
      amountBrl: 12500,
      fxRate: '5.00',
      fxRateSource: 'PTAX',
    });
  });

  it('SHOULD use the typed rate as MANUAL', async () => {
    await setup.create(
      'user-1',
      'trip-1',
      { ...body, amount: 2500, currency: 'USD', fxRate: '4.00' } as never,
      'en',
    );

    expect(spies.fx).not.toHaveBeenCalled();
    expect(spies.create.mock.calls[0][0].input).toMatchObject({
      amountBrl: 10000,
      fxRateSource: 'MANUAL',
    });
  });

  it('SHOULD ask for the rate WHEN none exists for the day', async () => {
    spies.fx.mockRejectedValue(new Error('none'));

    await expect(
      setup.create('user-1', 'trip-1', { ...body, currency: 'USD' } as never, 'en'),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'FX_RATE_REQUIRED' }) });
  });
});

describe('update', () => {
  const existing = settlementFixture({
    financeMode: TripSettlementFinanceMode.CREATE,
    from: { household: false, travelerIds: ['tr-2'] },
    to: { household: true, travelerIds: ['tr-1'] },
    transactionId: 'row-1',
  });

  beforeEach(() => {
    spies.get.mockResolvedValue(existing);
    spies.rows.mockResolvedValue([
      { accountId: 'a', accountName: 'Checking', id: 'row-1', owner: 'USER', ownerId: 'user-1' },
    ]);
  });

  it('SHOULD update the CREATE row in place with the new amount', async () => {
    await setup.update('user-1', 'settlement-1', { amount: 60000 }, 'en');

    expect(spies.updateRow.mock.calls[0][0]).toMatchObject({
      accountId: 'a',
      transactionId: 'row-1',
      value: 60000,
    });
    expect(spies.update.mock.calls[0][0].input).toMatchObject({
      amount: 60000,
      transactionId: 'row-1',
    });
  });

  it('SHOULD refuse to change the sides while the settlement has a row', async () => {
    await expect(
      setup.update('user-1', 'settlement-1', { from: 'HOUSEHOLD', to: 'TRAVELER:tr-2' }, 'en'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SETTLEMENT_DIRECTION_LOCKED' }),
    });
  });

  it('SHOULD delete the row WHEN the mode goes to NONE', async () => {
    await setup.update(
      'user-1',
      'settlement-1',
      { financeMode: TripSettlementFinanceMode.NONE },
      'en',
    );

    expect(spies.deleteRow).toHaveBeenCalledWith({ transactionId: 'row-1' });
    expect(spies.update.mock.calls[0][0].input).toMatchObject({ transactionId: null });
  });

  it('SHOULD release a LINK row AND create a new one WHEN the mode goes LINK to CREATE', async () => {
    spies.get.mockResolvedValue({
      ...existing,
      financeMode: TripSettlementFinanceMode.LINK,
      linkedPreviousCategoryId: 'cat-1',
    });
    spies.createRow.mockResolvedValue({
      accountId: 'a',
      accountName: 'x',
      transactionId: 'row-new',
    });

    await setup.update(
      'user-1',
      'settlement-1',
      { accountId: 'a', financeMode: TripSettlementFinanceMode.CREATE },
      'en',
    );

    expect(spies.release).toHaveBeenCalledWith({
      previousCategoryId: 'cat-1',
      transactionId: 'row-1',
    });
    expect(spies.update.mock.calls[0][0].input).toMatchObject({
      linkedPreviousCategoryId: null,
      transactionId: 'row-new',
    });
  });

  it('SHOULD forbid editing a settlement whose row belongs to another member', async () => {
    spies.rows.mockResolvedValue([
      { accountId: 'a', accountName: 'x', id: 'row-1', owner: 'USER', ownerId: 'user-2' },
    ]);

    await expect(
      setup.update('user-1', 'settlement-1', { amount: 1 }, 'en'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('SHOULD keep the stored rate WHEN currency and date do not change', async () => {
    spies.get.mockResolvedValue({
      ...existing,
      amount: 2500,
      currency: 'USD',
      financeMode: TripSettlementFinanceMode.NONE,
      fxRate: '5',
      fxRateSource: 'PTAX',
      transactionId: null,
    });
    spies.resolve.mockResolvedValue(resolved);
    spies.read.mockResolvedValue({
      ...splitResult,
      context: { ...context, trip: tripFixture({ currency: 'USD' }) },
    });

    await setup.update('user-1', 'settlement-1', { note: 'x' }, 'en');

    expect(spies.fx).not.toHaveBeenCalled();
    expect(spies.update.mock.calls[0][0].input).toMatchObject({
      amountBrl: 12500,
      fxRate: '5',
      note: 'x',
    });
  });
});

describe('delete, waive, list, candidates, home', () => {
  it('SHOULD delete the settlement AND its CREATE row', async () => {
    spies.get.mockResolvedValue(
      settlementFixture({ financeMode: TripSettlementFinanceMode.CREATE, transactionId: 'row-1' }),
    );
    spies.rows.mockResolvedValue([{ id: 'row-1', owner: 'USER', ownerId: 'user-1' }]);

    await setup.delete('user-1', 'settlement-1');

    expect(spies.delete).toHaveBeenCalledWith({ id: 'settlement-1' });
    expect(spies.deleteRow).toHaveBeenCalledWith({ transactionId: 'row-1' });
  });

  it('SHOULD release the LINK row on delete', async () => {
    spies.get.mockResolvedValue(
      settlementFixture({
        financeMode: TripSettlementFinanceMode.LINK,
        linkedPreviousCategoryId: 'cat-1',
        transactionId: 'row-1',
      }),
    );
    spies.rows.mockResolvedValue([{ id: 'row-1', owner: 'FAMILY', ownerId: 'fam-1' }]);

    await setup.delete('user-1', 'settlement-1');

    expect(spies.release).toHaveBeenCalledWith({
      previousCategoryId: 'cat-1',
      transactionId: 'row-1',
    });
  });

  it('SHOULD delete a trip only settlement with no finance step', async () => {
    spies.get.mockResolvedValue(settlementFixture());

    await setup.delete('user-1', 'settlement-1');

    expect(spies.deleteRow).not.toHaveBeenCalled();
    expect(spies.release).not.toHaveBeenCalled();
  });

  it('SHOULD waive a group AND answer the waived items', async () => {
    spies.waive.mockResolvedValue([settlementFixture({ kind: TripSettlementKind.WAIVED })]);

    const result = await setup.waive('user-1', 'trip-1', 'TRAVELER:tr-2');

    expect(result.items[0]).toMatchObject({ kind: 'WAIVED' });
    expect(spies.waive.mock.calls[0][0]).toMatchObject({
      group: 'TRAVELER:tr-2',
      tripId: 'trip-1',
    });
  });

  it('SHOULD list the page with the redacted account of another member', async () => {
    spies.list.mockResolvedValue({
      context,
      items: [
        settlementFixture({
          financeMode: TripSettlementFinanceMode.CREATE,
          transactionId: 'row-1',
        }),
      ],
      nextCursor: null,
    });
    spies.rows.mockResolvedValue([
      { accountId: 'a', accountName: 'Private', id: 'row-1', owner: 'USER', ownerId: 'user-2' },
    ]);

    const result = await setup.list('user-1', 'trip-1', {});

    expect(result.items[0]).toMatchObject({
      canEdit: false,
      transaction: { accountId: null, accountName: null, id: 'row-1', redacted: true },
    });
  });

  it('SHOULD answer the link candidates with their lookups', async () => {
    spies.candidates.mockResolvedValue([
      {
        accountId: 'a',
        accountName: 'Checking',
        categoryId: 'c',
        categoryName: 'Others',
        date: '2027-03-22',
        description: 'Pix',
        id: 'row-1',
        value: 500,
      },
    ]);

    const result = await setup.candidates('user-1', 'trip-1', {
      currency: 'BRL',
      date: '2027-03-24',
      direction: 'IN',
    });

    expect(result.lookups).toEqual({
      accounts: { a: { name: 'Checking' } },
      categories: { c: { name: 'Others' } },
    });
  });

  it('SHOULD build the Home line from the largest debtor', async () => {
    spies.read.mockResolvedValue({
      ...splitResult,
      settlement: {
        ...splitResult.settlement,
        groups: [
          { key: 'HOUSEHOLD', net: 190, settled: false },
          { key: 'TRAVELER:tr-2', net: -100, settled: false },
          { key: 'TRAVELER:tr-3', net: -90, settled: false },
        ],
      },
    });

    await expect(setup.homeLines(owners as never, 'trip-1')).resolves.toEqual([
      {
        amount: 100,
        debtor: 'TRAVELER:tr-2',
        debtorName: 'Guest One',
        householdOwes: false,
        kind: 'SETTLEMENT',
        moreCount: 1,
      },
    ]);
  });

  it('SHOULD say the household owes WHEN it is the only debtor', async () => {
    spies.read.mockResolvedValue({
      ...splitResult,
      settlement: {
        ...splitResult.settlement,
        groups: [
          { key: 'HOUSEHOLD', net: -70, settled: false },
          { key: 'GROUP:g1', net: 70, settled: false },
        ],
      },
    });

    await expect(setup.homeLines(owners as never, 'trip-1')).resolves.toMatchObject([
      { amount: 70, debtor: 'GROUP:g1', householdOwes: true, moreCount: 0 },
    ]);
  });

  it('SHOULD show no Home line WHEN all settled, the split is off or nobody owes', async () => {
    spies.read.mockResolvedValue({
      ...splitResult,
      settlement: {
        ...splitResult.settlement,
        summary: { ...splitResult.settlement.summary, allSettled: true },
      },
    });
    await expect(setup.homeLines(owners as never, 'trip-1')).resolves.toEqual([]);

    spies.read.mockResolvedValue({
      ...splitResult,
      context: { ...context, settings: { enabled: false } },
    });
    await expect(setup.homeLines(owners as never, 'trip-1')).resolves.toEqual([]);

    spies.read.mockResolvedValue({
      ...splitResult,
      settlement: {
        ...splitResult.settlement,
        groups: [{ key: 'HOUSEHOLD', net: 0, settled: true }],
      },
    });
    await expect(setup.homeLines(owners as never, 'trip-1')).resolves.toEqual([]);
  });

  it('SHOULD delete the CREATE rows AND release the LINK rows of a trip being deleted', async () => {
    spies.releaseRows.mockResolvedValue({
      created: ['row-1'],
      linked: [{ previousCategoryId: 'cat-1', transactionId: 'row-2' }],
    });

    await setup.releaseTripRows('user-1', 'trip-1');

    expect(spies.deleteRow).toHaveBeenCalledWith({ transactionId: 'row-1' });
    expect(spies.release).toHaveBeenCalledWith({
      previousCategoryId: 'cat-1',
      transactionId: 'row-2',
    });
  });
});
