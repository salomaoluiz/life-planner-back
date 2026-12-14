import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripPackingRepository } from './index';

const spies = {
  countByTrip: jest.fn(),
  countCategories: jest.fn(),
  createMany: jest.fn(),
  deleteById: jest.fn(),
  findById: jest.fn(),
  listByTrip: jest.fn(),
  lockTrip: jest.fn(),
  renameCategory: jest.fn(),
  setPacked: jest.fn(),
  unpack: jest.fn(),
  update: jest.fn(),
};
const row = {
  category: 'Clothes',
  category_key: 'clothes',
  created_at: new Date('2026-12-01T10:00:00Z'),
  created_by: 'u-1',
  id: 'p-1',
  name: 'Socks',
  name_key: 'socks',
  notes: null,
  packed_at: null,
  packed_by: null,
  quantity: 1,
  quantity_max: 7,
  quantity_mode: 'PER_DAY',
  to_buy: false,
  traveler_id: null,
  trip_id: 't-1',
  updated_at: new Date('2026-12-01T10:00:00Z'),
};
const database = {
  runInTransaction: jest.fn(async (work: () => Promise<unknown>) => work()),
};

let setup: TripPackingRepository;

beforeEach(async () => {
  jest.resetAllMocks();
  database.runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());

  const module = await Test.createTestingModule({
    providers: [
      TripPackingRepository,
      { provide: 'ITripPackingDatasource', useValue: spies },
      { provide: Database, useValue: database },
    ],
  }).compile();

  setup = module.get(TripPackingRepository);
});

describe('TripPackingRepository', () => {
  it('SHOULD map rows to entities on every read', async () => {
    spies.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    spies.listByTrip.mockResolvedValue([row]);

    await expect(setup.findById('p-1')).resolves.toMatchObject({
      categoryKey: 'clothes',
      quantityMax: 7,
      tripId: 't-1',
    });
    await expect(setup.findById('p-2')).resolves.toBeNull();
    await expect(setup.listByTrip('t-1')).resolves.toHaveLength(1);
  });
  it('SHOULD create in one insert AND skip the call for an empty batch', async () => {
    spies.createMany.mockResolvedValue([row]);

    await expect(setup.createMany('t-1', [], 'u-1')).resolves.toEqual([]);
    expect(spies.createMany).not.toHaveBeenCalled();

    await setup.createMany(
      't-1',
      [
        {
          category: 'Clothes',
          categoryKey: 'clothes',
          name: 'Socks',
          nameKey: 'socks',
          notes: null,
          quantity: null,
          quantityMax: null,
          quantityMode: 'NONE',
          toBuy: true,
          travelerId: 'tr-1',
        } as never,
      ],
      'u-1',
    );
    expect(spies.createMany.mock.calls[0][0][0]).toMatchObject({
      category_key: 'clothes',
      created_by: 'u-1',
      to_buy: true,
      traveler_id: 'tr-1',
      trip_id: 't-1',
    });
  });
  it('SHOULD pass the writes through AND map the result', async () => {
    spies.setPacked.mockResolvedValue(row);
    spies.update.mockResolvedValue(row);
    spies.countByTrip.mockResolvedValue(2);
    spies.countCategories.mockResolvedValue([]);
    spies.unpack.mockResolvedValue(3);
    spies.renameCategory.mockResolvedValue(['p-1']);

    await expect(setup.setPacked('p-1', 'u-1')).resolves.toMatchObject({ id: 'p-1' });
    await expect(
      setup.update('p-1', { name: 'Y', quantityMode: 'FIXED' as never, toBuy: true }),
    ).resolves.toMatchObject({ id: 'p-1' });
    await expect(setup.countByTrip('t-1')).resolves.toBe(2);
    await expect(setup.countCategories('t-1')).resolves.toEqual([]);
    await expect(setup.unpack('t-1', null)).resolves.toBe(3);
    await expect(
      setup.renameCategory('t-1', 'a', { category: 'B', categoryKey: 'b' }),
    ).resolves.toEqual({ ids: ['p-1'] });
    await setup.deleteById('p-1');

    expect(spies.update).toHaveBeenCalledWith('p-1', {
      name: 'Y',
      quantity_mode: 'FIXED',
      to_buy: true,
    });
    expect(spies.deleteById).toHaveBeenCalledWith('p-1');
  });
  it('SHOULD map every changed field of an update', async () => {
    spies.update.mockResolvedValue(row);

    await setup.update('p-1', {
      category: 'C',
      categoryKey: 'c',
      nameKey: 'n',
      notes: 'x',
      quantity: 2,
      quantityMax: 3,
      travelerId: null,
    });

    expect(spies.update).toHaveBeenCalledWith('p-1', {
      category: 'C',
      category_key: 'c',
      name_key: 'n',
      notes: 'x',
      quantity: 2,
      quantity_max: 3,
      traveler_id: null,
    });
  });
  it('SHOULD lock the trip row inside one transaction', async () => {
    const work = jest.fn().mockResolvedValue('done');

    await expect(setup.withTripLock('t-1', work)).resolves.toBe('done');
    expect(spies.lockTrip).toHaveBeenCalledWith('t-1');
    expect(database.runInTransaction).toHaveBeenCalledTimes(1);
  });
});
