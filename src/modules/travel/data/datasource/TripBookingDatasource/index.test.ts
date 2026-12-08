import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripBookingDatasource } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
};
const client = { tripBooking: spies };

let setup: TripBookingDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripBookingDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripBookingDatasource);
});

describe('TripBookingDatasource', () => {
  it('SHOULD count, read AND delete', async () => {
    spies.count.mockResolvedValue(4);
    spies.findUnique.mockResolvedValue({ id: 'b-1' });
    spies.findMany.mockResolvedValue([{ id: 'b-1' }]);

    await expect(setup.count('t-1')).resolves.toBe(4);
    await expect(setup.findById('b-1')).resolves.toEqual({ id: 'b-1' });
    await expect(setup.list('t-1')).resolves.toEqual([{ id: 'b-1' }]);
    await setup.delete('b-1');

    expect(spies.count).toHaveBeenCalledWith({ where: { trip_id: 't-1' } });
    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ start_date: 'asc' }, { start_time: 'asc' }, { id: 'asc' }],
        where: { trip_id: 't-1' },
      }),
    );
    expect(spies.delete).toHaveBeenCalledWith({ where: { id: 'b-1' } });
  });

  it('SHOULD create with the traveler links AND replace them on update', async () => {
    spies.create.mockResolvedValue({ id: 'b-1' });
    spies.update.mockResolvedValue({ id: 'b-1' });

    await setup.create({ title: 'x' } as never, ['tr-1']);
    await setup.update('b-1', { title: 'y' }, ['tr-2']);

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { title: 'x', travelers: { create: [{ traveler_id: 'tr-1' }] } },
      }),
    );
    expect(spies.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { title: 'y', travelers: { create: [{ traveler_id: 'tr-2' }], deleteMany: {} } },
        where: { id: 'b-1' },
      }),
    );
  });
});
