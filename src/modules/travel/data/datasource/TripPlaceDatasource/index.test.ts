import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripPlaceDatasource } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const client = { tripPlace: spies };

let setup: TripPlaceDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripPlaceDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripPlaceDatasource);
});

describe('TripPlaceDatasource', () => {
  it('SHOULD count, create, read, update AND delete', async () => {
    spies.count.mockResolvedValue(7);
    spies.create.mockResolvedValue({ id: 'p-1' });
    spies.findUnique.mockResolvedValue({ id: 'p-1' });
    spies.update.mockResolvedValue({ id: 'p-1' });

    await expect(setup.countByTrip('t-1')).resolves.toBe(7);
    expect(spies.count).toHaveBeenCalledWith({ where: { trip_id: 't-1' } });
    await expect(setup.create({ name: 'x', trip_id: 't-1' })).resolves.toEqual({ id: 'p-1' });
    await expect(setup.findById('p-1')).resolves.toEqual({ id: 'p-1' });
    await expect(setup.update('p-1', { name: 'y' })).resolves.toEqual({ id: 'p-1' });
    expect(spies.update).toHaveBeenCalledWith({ data: { name: 'y' }, where: { id: 'p-1' } });
    await setup.deleteById('p-1');
    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'p-1' } });
  });

  it('SHOULD list the places of a trip in creation order', async () => {
    spies.findMany.mockResolvedValue([{ id: 'p-1' }]);

    await expect(setup.listByTrip('t-1')).resolves.toEqual([{ id: 'p-1' }]);
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { trip_id: 't-1' },
    });
  });

  it('SHOULD read the visited places of the trips of the owners in ONE query', async () => {
    spies.findMany.mockResolvedValue([]);

    await setup.listVisited([
      { owner: 'USER' as never, ownerId: 'u-1' },
      { owner: 'FAMILY' as never, ownerId: 'f-1' },
    ]);

    expect(spies.findMany).toHaveBeenCalledTimes(1);
    expect(spies.findMany.mock.calls[0][0]).toMatchObject({
      relationLoadStrategy: 'join',
      where: {
        trip: {
          OR: [
            { owner: 'USER', owner_id: 'u-1' },
            { owner: 'FAMILY', owner_id: 'f-1' },
          ],
        },
        visited_on: { not: null },
      },
    });
  });
});
