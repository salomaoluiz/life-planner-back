import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripPlaceCategoryDatasource } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  createMany: jest.fn(),
  delete: jest.fn(),
  deleteMany: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  groupBy: jest.fn(),
  placeGroupBy: jest.fn(),
  update: jest.fn(),
};
const client = {
  tripPlace: { groupBy: spies.placeGroupBy },
  tripPlaceCategory: {
    count: spies.count,
    create: spies.create,
    createMany: spies.createMany,
    delete: spies.delete,
    deleteMany: spies.deleteMany,
    findFirst: spies.findFirst,
    findMany: spies.findMany,
    findUnique: spies.findUnique,
    update: spies.update,
  },
};
const data = {
  color: '#E8590C',
  icon: 'food',
  name: 'Food',
  name_key: 'food',
  owner: 'USER' as never,
  owner_id: 'u-1',
  suggestion_key: null,
};

let setup: TripPlaceCategoryDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripPlaceCategoryDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripPlaceCategoryDatasource);
});

describe('TripPlaceCategoryDatasource', () => {
  it('SHOULD create a custom category with a plain insert', async () => {
    spies.create.mockResolvedValue({ id: 'c-1' });

    await expect(setup.create(data)).resolves.toEqual({ id: 'c-1' });
    expect(spies.createMany).not.toHaveBeenCalled();
  });

  it('SHOULD create a suggestion ignoring duplicates AND read the row back', async () => {
    spies.findFirst.mockResolvedValue({ id: 'c-2' });

    await expect(setup.create({ ...data, suggestion_key: 'FOOD' })).resolves.toEqual({ id: 'c-2' });
    expect(spies.createMany).toHaveBeenCalledWith({
      data: [{ ...data, suggestion_key: 'FOOD' }],
      skipDuplicates: true,
    });
    expect(spies.findFirst).toHaveBeenCalledWith({
      where: { owner: 'USER', owner_id: 'u-1', suggestion_key: 'FOOD' },
    });
  });

  it('SHOULD list the categories with the grouped place counts in two reads', async () => {
    spies.findMany.mockResolvedValue([{ id: 'c-1' }, { id: 'c-2' }]);
    spies.placeGroupBy.mockResolvedValue([{ _count: { _all: 3 }, category_id: 'c-1' }]);

    await expect(
      setup.listWithCounts([{ owner: 'USER' as never, ownerId: 'u-1' }]),
    ).resolves.toEqual([
      { id: 'c-1', placeCount: 3 },
      { id: 'c-2', placeCount: 0 },
    ]);
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      where: { OR: [{ owner: 'USER', owner_id: 'u-1' }] },
    });
  });

  it('SHOULD skip the count read WHEN there is no category', async () => {
    spies.findMany.mockResolvedValue([]);

    await expect(
      setup.listWithCounts([{ owner: 'USER' as never, ownerId: 'u-1' }]),
    ).resolves.toEqual([]);
    expect(spies.placeGroupBy).not.toHaveBeenCalled();
  });

  it('SHOULD find, count, update, delete AND purge', async () => {
    spies.count.mockResolvedValue(4);
    spies.findUnique.mockResolvedValue({ id: 'c-1' });
    spies.findMany.mockResolvedValue([{ id: 'c-1' }]);
    spies.findFirst.mockResolvedValue({ id: 'c-1' });
    spies.update.mockResolvedValue({ id: 'c-1' });
    spies.deleteMany.mockResolvedValue({ count: 2 });

    await expect(setup.countByOwner('USER' as never, 'u-1')).resolves.toBe(4);
    await expect(setup.findById('c-1')).resolves.toEqual({ id: 'c-1' });
    await expect(setup.findByIds(['c-1'])).resolves.toEqual([{ id: 'c-1' }]);
    await expect(setup.findByNameKey('USER' as never, 'u-1', 'food')).resolves.toEqual({
      id: 'c-1',
    });
    expect(spies.findFirst).toHaveBeenCalledWith({
      where: { archived_at: null, name_key: 'food', owner: 'USER', owner_id: 'u-1' },
    });
    await setup.update('c-1', { name: 'X' });
    expect(spies.update).toHaveBeenCalledWith({ data: { name: 'X' }, where: { id: 'c-1' } });
    await setup.deleteById('c-1');
    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'c-1' } });
    await expect(setup.deleteByOwner('USER' as never, 'u-1')).resolves.toBe(2);
  });
});
