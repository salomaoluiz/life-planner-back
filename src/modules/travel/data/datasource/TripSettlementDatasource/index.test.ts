import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripSettlementDatasource } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  deleteMany: jest.fn(),
  findFirst: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const client = { tripSettlement: spies };
const data = { amount: 1 } as never;

let setup: TripSettlementDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripSettlementDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripSettlementDatasource);
});

describe('TripSettlementDatasource', () => {
  it('SHOULD count the settlements of a trip', async () => {
    spies.count.mockResolvedValue(3);

    await expect(setup.count('trip-1')).resolves.toBe(3);
    expect(spies.count).toHaveBeenCalledWith({ where: { trip_id: 'trip-1' } });
  });

  it('SHOULD count the settlements each traveler is on, once per settlement', async () => {
    spies.findMany.mockResolvedValue([
      { from_traveler_ids: ['t1', 't2'], to_traveler_ids: ['t1'] },
      { from_traveler_ids: ['t3'], to_traveler_ids: ['t2'] },
    ]);

    const counts = await setup.countByTravelers('trip-1', ['t1', 't2']);

    expect(counts.get('t1')).toBe(1);
    expect(counts.get('t2')).toBe(2);
    expect(counts.has('t3')).toBe(false);
  });

  it('SHOULD create with the author on both stamps', async () => {
    await setup.create('trip-1', data, 'user-1');

    expect(spies.create).toHaveBeenCalledWith({
      data: { amount: 1, created_by: 'user-1', trip_id: 'trip-1', updated_by: 'user-1' },
    });
  });

  it('SHOULD update AND stamp the editor', async () => {
    await setup.update('s-1', data, 'user-2');

    expect(spies.update).toHaveBeenCalledWith({
      data: { amount: 1, updated_by: 'user-2' },
      where: { id: 's-1' },
    });
  });

  it('SHOULD tell whether a delete removed a row', async () => {
    spies.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    await expect(setup.delete('s-1')).resolves.toBe(true);
    await expect(setup.delete('s-2')).resolves.toBe(false);
  });

  it('SHOULD find by id, by row and all of a trip newest first', async () => {
    await setup.find('s-1');
    await setup.findByTransaction('row-1');
    await setup.findAll('trip-1');

    expect(spies.findUnique).toHaveBeenCalledWith({ where: { id: 's-1' } });
    expect(spies.findFirst).toHaveBeenCalledWith({ where: { transaction_id: 'row-1' } });
    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      where: { trip_id: 'trip-1' },
    });
  });

  it('SHOULD page by the keyset AND filter by traveler', async () => {
    await setup.list('trip-1', { cursor: '2027-03-22|s-9', limit: 51, travelerId: 't1' });

    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: 51,
      where: {
        AND: [
          { trip_id: 'trip-1' },
          { OR: [{ from_traveler_ids: { has: 't1' } }, { to_traveler_ids: { has: 't1' } }] },
          {
            OR: [
              { date: { lt: new Date('2027-03-22T00:00:00.000Z') } },
              { date: new Date('2027-03-22T00:00:00.000Z'), id: { lt: 's-9' } },
            ],
          },
        ],
      },
    });
  });

  it('SHOULD list the first page with no extra filters', async () => {
    await setup.list('trip-1', { limit: 51 });

    expect(spies.findMany).toHaveBeenCalledWith({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: 51,
      where: { AND: [{ trip_id: 'trip-1' }] },
    });
  });
});
