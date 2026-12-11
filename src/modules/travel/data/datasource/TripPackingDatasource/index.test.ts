import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripPackingDatasource } from './index';

const spies = {
  count: jest.fn(),
  createManyAndReturn: jest.fn(),
  delete: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  findUniqueOrThrow: jest.fn(),
  queryRaw: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  updateManyAndReturn: jest.fn(),
};
const client = {
  $queryRaw: spies.queryRaw,
  tripPackingItem: {
    count: spies.count,
    createManyAndReturn: spies.createManyAndReturn,
    delete: spies.delete,
    findMany: spies.findMany,
    findUnique: spies.findUnique,
    findUniqueOrThrow: spies.findUniqueOrThrow,
    update: spies.update,
    updateMany: spies.updateMany,
    updateManyAndReturn: spies.updateManyAndReturn,
  },
};

let setup: TripPackingDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripPackingDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripPackingDatasource);
});

describe('TripPackingDatasource', () => {
  it('SHOULD count, list, read, create, update AND delete items', async () => {
    spies.count.mockResolvedValue(3);
    spies.findMany.mockResolvedValue([{ id: 'i-1' }]);
    spies.findUnique.mockResolvedValue({ id: 'i-1' });
    spies.createManyAndReturn.mockResolvedValue([{ id: 'i-1' }]);
    spies.update.mockResolvedValue({ id: 'i-1' });

    await expect(setup.countByTrip('t-1')).resolves.toBe(3);
    await expect(setup.listByTrip('t-1')).resolves.toEqual([{ id: 'i-1' }]);
    await expect(setup.findById('i-1')).resolves.toEqual({ id: 'i-1' });
    await expect(setup.createMany([{ name: 'x' } as never])).resolves.toEqual([{ id: 'i-1' }]);
    await expect(setup.update('i-1', { name: 'y' })).resolves.toEqual({ id: 'i-1' });
    await setup.deleteById('i-1');

    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: 't-1' },
    });
    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'i-1' } });
  });
  it('SHOULD lock the trip row AND group the category counts in one statement', async () => {
    spies.queryRaw.mockResolvedValue([{ categoryKey: 'clothes', total: 2 }]);

    await setup.lockTrip('t-1');
    await expect(setup.countCategories('t-1')).resolves.toEqual([
      { categoryKey: 'clothes', total: 2 },
    ]);

    expect(spies.queryRaw).toHaveBeenCalledTimes(2);
  });
  it('SHOULD tick once AND untick by clearing both fields', async () => {
    spies.findUniqueOrThrow.mockResolvedValue({ id: 'i-1', packed_by: 'u-1' });
    spies.update.mockResolvedValue({ id: 'i-1', packed_by: null });

    await expect(setup.setPacked('i-1', 'u-1')).resolves.toMatchObject({ packed_by: 'u-1' });
    expect(spies.updateMany).toHaveBeenCalledWith({
      data: { packed_at: expect.any(Date), packed_by: 'u-1' },
      where: { id: 'i-1', packed_at: null },
    });

    await setup.setPacked('i-1', null);
    expect(spies.update).toHaveBeenCalledWith({
      data: { packed_at: null, packed_by: null },
      where: { id: 'i-1' },
    });
  });
  it('SHOULD unpack by scope in one UPDATE', async () => {
    spies.updateMany.mockResolvedValue({ count: 4 });

    await expect(setup.unpack('t-1', undefined)).resolves.toBe(4);
    await setup.unpack('t-1', null);
    await setup.unpack('t-1', 'tr-1');

    expect(spies.updateMany).toHaveBeenNthCalledWith(1, {
      data: { packed_at: null, packed_by: null },
      where: { packed_at: { not: null }, trip_id: 't-1' },
    });
    expect(spies.updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: expect.objectContaining({ traveler_id: null }) }),
    );
    expect(spies.updateMany).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ where: expect.objectContaining({ traveler_id: 'tr-1' }) }),
    );
  });
  it('SHOULD rename a category in one UPDATE AND return the moved ids', async () => {
    spies.updateManyAndReturn.mockResolvedValue([{ id: 'i-1' }, { id: 'i-2' }]);

    await expect(
      setup.renameCategory('t-1', 'roupas', { category: 'Frio', categoryKey: 'frio' }),
    ).resolves.toEqual(['i-1', 'i-2']);
    expect(spies.updateManyAndReturn).toHaveBeenCalledWith({
      data: { category: 'Frio', category_key: 'frio' },
      select: { id: true },
      where: { category_key: 'roupas', trip_id: 't-1' },
    });
  });
});
