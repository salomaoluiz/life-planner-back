import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';
import { TripShareTargetKind } from '@travel/domain/enum';

import { TripSplitDatasource } from './index';

const spies = {
  groupCreate: jest.fn(),
  groupDeleteMany: jest.fn(),
  groupFindMany: jest.fn(),
  groupUpdate: jest.fn(),
  guestCount: jest.fn(),
  guestCreate: jest.fn(),
  guestDeleteMany: jest.fn(),
  guestFindMany: jest.fn(),
  guestFindUnique: jest.fn(),
  guestGroupBy: jest.fn(),
  guestUpdate: jest.fn(),
  personCreateMany: jest.fn(),
  personDeleteMany: jest.fn(),
  personGroupBy: jest.fn(),
  personUpdate: jest.fn(),
  settingsFindUnique: jest.fn(),
  settingsUpsert: jest.fn(),
  shareCreateMany: jest.fn(),
  shareDelete: jest.fn(),
  shareDeleteMany: jest.fn(),
  shareFindMany: jest.fn(),
  shareUpdate: jest.fn(),
  travelerUpdateMany: jest.fn(),
};
const client = {
  $transaction: async (callback: (tx: unknown) => unknown) => callback(client),
  tripExpenseShare: {
    createMany: spies.shareCreateMany,
    delete: spies.shareDelete,
    deleteMany: spies.shareDeleteMany,
    findMany: spies.shareFindMany,
    update: spies.shareUpdate,
  },
  tripExpenseSharePerson: {
    createMany: spies.personCreateMany,
    deleteMany: spies.personDeleteMany,
    groupBy: spies.personGroupBy,
    update: spies.personUpdate,
  },
  tripGuestExpense: {
    count: spies.guestCount,
    create: spies.guestCreate,
    deleteMany: spies.guestDeleteMany,
    findMany: spies.guestFindMany,
    findUnique: spies.guestFindUnique,
    groupBy: spies.guestGroupBy,
    update: spies.guestUpdate,
  },
  tripSplitGroup: {
    create: spies.groupCreate,
    deleteMany: spies.groupDeleteMany,
    findMany: spies.groupFindMany,
    update: spies.groupUpdate,
  },
  tripSplitSettings: { findUnique: spies.settingsFindUnique, upsert: spies.settingsUpsert },
  tripTraveler: { updateMany: spies.travelerUpdateMany },
};
const share = {
  mode: 'EQUAL' as const,
  people: [{ amount: null, travelerId: 't1', weight: null }],
  state: 'SHARED' as const,
  target: { id: 'tx-1', kind: TripShareTargetKind.TRANSACTION },
};

let setup: TripSplitDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripSplitDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripSplitDatasource);
});

describe('TripSplitDatasource', () => {
  it('SHOULD replace the share of a target AND its people in one transaction', async () => {
    spies.shareFindMany.mockResolvedValue([{ id: 'new' }]);

    const result = await setup.writeShares('trip-1', { deletes: [], upserts: [share] }, 'user-1');

    expect(spies.shareDeleteMany).toHaveBeenCalledWith({
      where: { OR: [{ transaction_id: 'tx-1' }], trip_id: 'trip-1' },
    });
    expect(spies.shareCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({
        mode: 'EQUAL',
        state: 'SHARED',
        target_kind: 'TRANSACTION',
        transaction_id: 'tx-1',
        trip_id: 'trip-1',
      }),
    );
    expect(spies.personCreateMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ traveler_id: 't1' }),
    ]);
    expect(result).toEqual([{ id: 'new' }]);
  });

  it('SHOULD only delete when there is nothing to upsert', async () => {
    const result = await setup.writeShares(
      'trip-1',
      { deletes: [{ id: 'plan-1', kind: TripShareTargetKind.INSTALLMENT_PLAN }], upserts: [] },
      null,
    );

    expect(spies.shareDeleteMany).toHaveBeenCalledWith({
      where: { OR: [{ installment_plan_id: 'plan-1' }], trip_id: 'trip-1' },
    });
    expect(spies.shareCreateMany).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });

  it('SHOULD create a guest expense with its share AND replace the share on update', async () => {
    spies.guestCreate.mockResolvedValue({ id: 'g-1', trip_id: 'trip-1' });
    spies.guestUpdate.mockResolvedValue({ id: 'g-1', trip_id: 'trip-1' });

    await setup.createGuestExpense('trip-1', { description: 'Tour' } as never, share, 'user-1');
    await setup.updateGuestExpense('g-1', { description: 'Tour 2' } as never, share, 'user-1');
    await setup.updateGuestExpense('g-1', { description: 'Tour 3' } as never, null, 'user-1');

    expect(spies.shareCreateMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ guest_expense_id: 'g-1', target_kind: 'GUEST_EXPENSE' }),
    );
    expect(spies.shareDeleteMany).toHaveBeenCalledTimes(1);
    expect(spies.shareCreateMany).toHaveBeenCalledTimes(2);
  });

  it('SHOULD read settings, shares, groups, guest expenses AND the count', async () => {
    spies.settingsFindUnique.mockResolvedValue({ enabled: true });
    spies.shareFindMany.mockResolvedValue([{ id: 's' }]);
    spies.groupFindMany.mockResolvedValue([{ id: 'g' }]);
    spies.guestFindMany.mockResolvedValue([{ id: 'x' }]);
    spies.guestFindUnique.mockResolvedValue({ id: 'x' });
    spies.guestCount.mockResolvedValue(2);
    spies.guestDeleteMany.mockResolvedValue({ count: 1 });

    await expect(setup.findSettings('t')).resolves.toEqual({ enabled: true });
    await expect(setup.findShares('t')).resolves.toEqual([{ id: 's' }]);
    await expect(setup.findGroups('t')).resolves.toEqual([{ id: 'g' }]);
    await expect(setup.listGuestExpenses('t')).resolves.toEqual([{ id: 'x' }]);
    await expect(setup.findGuestExpense('x')).resolves.toEqual({ id: 'x' });
    await expect(setup.countGuestExpenses('t')).resolves.toBe(2);
    await expect(setup.deleteGuestExpense('x')).resolves.toBe(true);
  });

  it('SHOULD save the settings by upsert', async () => {
    await setup.saveSettings('t', true, 'EQUAL_ALL', 'u');

    expect(spies.settingsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { trip_id: 't' } }),
    );
  });

  it('SHOULD count the shares and the guest expenses of each traveler', async () => {
    spies.personGroupBy.mockResolvedValue([{ _count: { _all: 3 }, traveler_id: 't1' }]);
    spies.guestGroupBy.mockResolvedValue([{ _count: { _all: 1 }, paid_by_traveler_id: 't2' }]);

    await expect(setup.findUsage('t', ['t1', 't2'])).resolves.toEqual([
      { paidCount: 0, shareCount: 3, travelerId: 't1' },
      { paidCount: 1, shareCount: 0, travelerId: 't2' },
    ]);
    await expect(setup.findUsage('t', [])).resolves.toEqual([]);
  });

  it('SHOULD prune the finance shares that are not valid, keeping guest expense shares', async () => {
    spies.shareDeleteMany.mockResolvedValue({ count: 2 });

    await expect(
      setup.pruneShares('t', [{ id: 'tx-1', kind: TripShareTargetKind.TRANSACTION }]),
    ).resolves.toBe(2);
    await setup.pruneShares('t', []);

    expect(spies.shareDeleteMany).toHaveBeenCalledTimes(2);
  });

  it('SHOULD drop the people, turn AMOUNTS into WEIGHTS, delete empty shares AND the guest expenses they paid', async () => {
    spies.guestDeleteMany.mockResolvedValue({ count: 1 });
    spies.shareFindMany.mockResolvedValue([
      {
        id: 'amounts',
        mode: 'AMOUNTS',
        people: [
          { amount: 7000, traveler_id: 'gone' },
          { amount: 3000, traveler_id: 'a' },
          { amount: 1500, traveler_id: 'b' },
        ],
      },
      { id: 'alone', mode: 'EQUAL', people: [{ amount: null, traveler_id: 'gone' }] },
    ]);

    const result = await setup.redistribute('t', ['gone']);

    expect(result).toEqual({ deletedGuestExpenses: 1, unsharedTargets: 1 });
    expect(spies.shareDelete).toHaveBeenCalledWith({ where: { id: 'alone' } });
    expect(spies.shareUpdate).toHaveBeenCalledWith({
      data: { mode: 'WEIGHTS' },
      where: { id: 'amounts' },
    });
    expect(spies.personUpdate).toHaveBeenCalledTimes(2);
    expect(spies.personUpdate.mock.calls[0][0].data.weight).toBe(10);
    expect(spies.personUpdate.mock.calls[1][0].data.weight).toBe(5);
  });

  it('SHOULD replace the groups AND attach the travelers', async () => {
    spies.groupCreate.mockResolvedValue({ id: 'new' });
    spies.groupUpdate.mockResolvedValue({ id: 'old' });

    await setup.replaceGroups('t', [
      { id: 'old', name: 'Ana e Pedro', travelerIds: ['a', 'p'] },
      { name: 'Bia e Caio', travelerIds: ['b', 'c'] },
    ]);

    expect(spies.groupDeleteMany).toHaveBeenCalledWith({
      where: { id: { notIn: ['old'] }, trip_id: 't' },
    });
    expect(spies.travelerUpdateMany).toHaveBeenCalledTimes(3);
  });
});
