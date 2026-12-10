import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

import { TripBookingAttachmentDatasource } from './index';

const spies = {
  aggregate: jest.fn(),
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  findMany: jest.fn(),
  findUnique: jest.fn(),
  groupBy: jest.fn(),
  update: jest.fn(),
};
const client = {
  $executeRaw: jest.fn(),
  $queryRaw: jest.fn(),
  tripBookingAttachment: spies,
};

let setup: TripBookingAttachmentDatasource;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripBookingAttachmentDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(TripBookingAttachmentDatasource);
});

describe('TripBookingAttachmentDatasource', () => {
  it('SHOULD sum the owner bytes AND answer 0 for none', async () => {
    client.$queryRaw.mockResolvedValueOnce([{ total: BigInt(900) }]);
    await expect(setup.bytesByOwner(OwnerType.USER, 'u-1')).resolves.toBe(900);

    client.$queryRaw.mockResolvedValueOnce([{ total: null }]);
    await expect(setup.bytesByOwner(OwnerType.FAMILY, 'f-1')).resolves.toBe(0);
  });

  it('SHOULD count per booking in one grouped statement', async () => {
    spies.groupBy.mockResolvedValue([{ _count: { _all: 2 }, booking_id: 'b-1' }]);

    await expect(setup.countByBookings(['b-1', 'b-2'])).resolves.toEqual([
      { booking_id: 'b-1', count: 2 },
    ]);
    await expect(setup.countByBookings([])).resolves.toEqual([]);
    expect(spies.groupBy).toHaveBeenCalledTimes(1);
  });

  it('SHOULD insert at the end of the booking', async () => {
    spies.aggregate.mockResolvedValue({ _max: { position: 3 } });

    await setup.insert({ booking_id: 'b-1', id: 'a-1' } as never);

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ position: 4 }) }),
    );

    spies.aggregate.mockResolvedValue({ _max: { position: null } });
    await setup.insert({ booking_id: 'b-1', id: 'a-2' } as never);

    expect(spies.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ position: 0 }) }),
    );
  });

  it('SHOULD delete a row it finds AND answer null for a missing one', async () => {
    spies.findUnique.mockResolvedValueOnce({ id: 'a-1' }).mockResolvedValueOnce(null);

    await expect(setup.delete('a-1')).resolves.toEqual({ id: 'a-1' });
    await expect(setup.delete('a-2')).resolves.toBeNull();

    expect(spies.delete).toHaveBeenCalledTimes(1);
  });

  it('SHOULD list the keys that still have a row, in batches', async () => {
    spies.findMany.mockResolvedValue([{ storage_key: 'k1', thumb_key: 'k1.thumb.webp' }]);

    await expect(setup.existingStorageKeys(['k1'])).resolves.toEqual(['k1', 'k1.thumb.webp']);
    await setup.existingStorageKeys(Array.from({ length: 2500 }, (_, index) => `k${index}`));

    expect(spies.findMany).toHaveBeenCalledTimes(4);
  });

  it('SHOULD read, rename, lock AND reorder', async () => {
    spies.findMany.mockResolvedValue([]);
    spies.count.mockResolvedValue(1);

    await setup.list('b-1');
    await expect(setup.count('b-1')).resolves.toBe(1);
    await setup.rename('a-1', 'Novo');
    await setup.lockTrip('t-1');
    await setup.lockOwnerFiles(OwnerType.USER, 'u-1');
    await setup.setOrder('b-1', ['a-2', 'a-1']);
    await setup.setOrder('b-1', []);

    expect(spies.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { position: 'asc' }, where: { booking_id: 'b-1' } }),
    );
    expect(spies.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { name: 'Novo' }, where: { id: 'a-1' } }),
    );
    // The trip lock reads with `$queryRaw`; the owner lock (returns void) and the reorder go through `$executeRaw`.
    expect(client.$queryRaw).toHaveBeenCalledTimes(1);
    expect(client.$executeRaw).toHaveBeenCalledTimes(2);
  });
});
