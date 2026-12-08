import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripItineraryDatasource } from './index';

const spies = {
  dayDeleteMany: jest.fn(),
  dayFindMany: jest.fn(),
  dayUpsert: jest.fn(),
  executeRaw: jest.fn(),
  itemCount: jest.fn(),
  itemCreate: jest.fn(),
  itemDelete: jest.fn(),
  itemFindMany: jest.fn(),
  itemFindUnique: jest.fn(),
  itemUpdate: jest.fn(),
  queryRaw: jest.fn(),
};
const client = {
  $executeRaw: spies.executeRaw,
  $queryRaw: spies.queryRaw,
  tripItineraryDay: {
    deleteMany: spies.dayDeleteMany,
    findMany: spies.dayFindMany,
    upsert: spies.dayUpsert,
  },
  tripItineraryItem: {
    count: spies.itemCount,
    create: spies.itemCreate,
    delete: spies.itemDelete,
    findMany: spies.itemFindMany,
    findUnique: spies.itemFindUnique,
    update: spies.itemUpdate,
  },
};
const day = new Date('2027-04-14T00:00:00.000Z');

let setup: TripItineraryDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripItineraryDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripItineraryDatasource);
});

describe('TripItineraryDatasource', () => {
  it('SHOULD count, create, read, update AND delete items', async () => {
    spies.itemCount.mockResolvedValue(3);
    spies.itemCreate.mockResolvedValue({ id: 'i-1' });
    spies.itemFindUnique.mockResolvedValue({ id: 'i-1' });
    spies.itemUpdate.mockResolvedValue({ id: 'i-1' });
    spies.itemFindMany.mockResolvedValue([{ id: 'i-1' }]);

    await expect(setup.countByTrip('t-1')).resolves.toBe(3);
    expect(spies.itemCount).toHaveBeenCalledWith({
      where: { kind: { not: 'BOOKING' }, trip_id: 't-1' },
    });
    await expect(setup.countByDay('t-1', day)).resolves.toBe(3);
    expect(spies.itemCount).toHaveBeenLastCalledWith({
      where: { day, kind: { not: 'BOOKING' }, trip_id: 't-1' },
    });
    await expect(setup.createItem({ kind: 'NOTE' } as never)).resolves.toEqual({ id: 'i-1' });
    await expect(setup.findItem('i-1')).resolves.toEqual({ id: 'i-1' });
    await expect(setup.updateItem('i-1', { notes: 'x' })).resolves.toEqual({ id: 'i-1' });
    await expect(setup.listItems('t-1')).resolves.toEqual([{ id: 'i-1' }]);
    expect(spies.itemFindMany).toHaveBeenCalledWith({
      orderBy: [{ day: 'asc' }, { position: 'asc' }, { created_at: 'asc' }],
      where: { trip_id: 't-1' },
    });
    await setup.deleteItem('i-1');

    expect(spies.itemDelete).toHaveBeenCalledWith({ where: { id: 'i-1' } });
  });

  it('SHOULD read, upsert AND delete the day settings', async () => {
    spies.dayFindMany.mockResolvedValue([{ id: 'd-1' }]);
    spies.dayUpsert.mockResolvedValue({ id: 'd-1' });

    await expect(setup.listDays('t-1')).resolves.toEqual([{ id: 'd-1' }]);
    await expect(
      setup.upsertDay('t-1', day, { destination_id: null, title: 'Arrival' }),
    ).resolves.toEqual({ id: 'd-1' });
    expect(spies.dayUpsert).toHaveBeenCalledWith({
      create: { date: day, destination_id: null, title: 'Arrival', trip_id: 't-1' },
      update: { destination_id: null, title: 'Arrival' },
      where: { trip_id_date: { date: day, trip_id: 't-1' } },
    });
    await setup.deleteDay('t-1', day);

    expect(spies.dayDeleteMany).toHaveBeenCalledWith({ where: { date: day, trip_id: 't-1' } });
  });

  it('SHOULD lock the trip row AND write the positions in ONE statement', async () => {
    await setup.lockTrip('t-1');

    expect(spies.queryRaw.mock.calls[0][0].sql).toContain('FOR UPDATE');

    await setup.setOrder(['a', 'b', 'c']);

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
    expect(spies.executeRaw.mock.calls[0][0].values).toEqual(['a', 0, 'b', 1, 'c', 2]);

    await setup.setOrder([]);

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);
  });
});
