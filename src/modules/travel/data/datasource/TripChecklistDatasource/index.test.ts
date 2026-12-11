import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripChecklistDatasource } from './index';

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
};
const client = {
  $queryRaw: spies.queryRaw,
  tripChecklistItem: {
    count: spies.count,
    createManyAndReturn: spies.createManyAndReturn,
    delete: spies.delete,
    findMany: spies.findMany,
    findUnique: spies.findUnique,
    findUniqueOrThrow: spies.findUniqueOrThrow,
    update: spies.update,
    updateMany: spies.updateMany,
  },
};

let setup: TripChecklistDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripChecklistDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripChecklistDatasource);
});

describe('TripChecklistDatasource', () => {
  it('SHOULD count, list, read, create, update AND delete items', async () => {
    spies.count.mockResolvedValue(3);
    spies.findMany.mockResolvedValue([{ id: 'i-1' }]);
    spies.findUnique.mockResolvedValue({ id: 'i-1' });
    spies.createManyAndReturn.mockResolvedValue([{ id: 'i-1' }]);
    spies.update.mockResolvedValue({ id: 'i-1' });

    await expect(setup.countByTrip('t-1')).resolves.toBe(3);
    await expect(setup.listByTrip('t-1')).resolves.toEqual([{ id: 'i-1' }]);
    await expect(setup.findById('i-1')).resolves.toEqual({ id: 'i-1' });
    await expect(setup.createMany([{ title: 'x' } as never])).resolves.toEqual([{ id: 'i-1' }]);
    await expect(setup.update('i-1', { title: 'y' })).resolves.toEqual({ id: 'i-1' });
    await setup.deleteById('i-1');

    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: 't-1' },
    });
    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'i-1' } });
  });
  it('SHOULD lock the trip row FOR UPDATE', async () => {
    await setup.lockTrip('t-1');

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');
  });
  it('SHOULD tick only an open item and read it back', async () => {
    spies.findUniqueOrThrow.mockResolvedValue({ done_by: 'u-1', id: 'i-1' });

    await expect(setup.setDone('i-1', 'u-1')).resolves.toEqual({ done_by: 'u-1', id: 'i-1' });
    expect(spies.updateMany).toHaveBeenCalledWith({
      data: { done_at: expect.any(Date), done_by: 'u-1' },
      where: { done_at: null, id: 'i-1' },
    });
  });
  it('SHOULD untick by clearing both columns', async () => {
    spies.update.mockResolvedValue({ id: 'i-1' });

    await setup.setDone('i-1', null);

    expect(spies.update).toHaveBeenCalledWith({
      data: { done_at: null, done_by: null },
      where: { id: 'i-1' },
    });
  });
  it('SHOULD read the counts of every trip in ONE grouped statement', async () => {
    spies.queryRaw.mockResolvedValue([
      { done: 5, late: 2, nextDue: '2026-12-12', total: 12, tripId: 't-1' },
    ]);

    await expect(setup.countsForTrips(['t-1', 't-2'], '2026-12-08')).resolves.toHaveLength(1);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('GROUP BY');
  });
  it('SHOULD skip the counts query without trips', async () => {
    await expect(setup.countsForTrips([], '2026-12-08')).resolves.toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });
});
