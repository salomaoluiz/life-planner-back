import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { TripBookingAttachmentRepository } from './index';

const row = {
  booking_id: 'book-1',
  content_type: 'image/jpeg',
  created_at: new Date('2027-01-10T14:02:11.000Z'),
  extension: 'jpg',
  height: 10,
  id: 'att-1',
  name: 'Recibo',
  position: 0,
  sha256: 'a'.repeat(64),
  size_bytes: 100,
  storage_key: 'k',
  thumb_key: 'k.thumb.webp',
  thumb_size_bytes: 10,
  trip_id: 'trip-1',
  uploader: { id: 'u-1', name: 'Ana' },
  width: 20,
};
const datasource = {
  bytesByOwner: jest.fn(),
  count: jest.fn(),
  countByBookings: jest.fn(),
  delete: jest.fn(),
  existingStorageKeys: jest.fn(),
  findById: jest.fn(),
  insert: jest.fn(),
  list: jest.fn(),
  lockOwnerFiles: jest.fn(),
  lockTrip: jest.fn(),
  rename: jest.fn(),
  setOrder: jest.fn(),
};
const db = { runInTransaction: jest.fn(async (work: () => Promise<unknown>) => work()) };
const setup = new TripBookingAttachmentRepository(datasource as never, db as never);

beforeEach(() => jest.clearAllMocks());

describe('TripBookingAttachmentRepository', () => {
  it('SHOULD map rows to entities', async () => {
    datasource.findById.mockResolvedValue(row);
    datasource.list.mockResolvedValue([{ ...row, uploader: null }]);

    await expect(setup.findById('att-1')).resolves.toEqual(
      expect.objectContaining({
        bookingId: 'book-1',
        sizeBytes: 100,
        thumbKey: 'k.thumb.webp',
        uploadedBy: { id: 'u-1', name: 'Ana' },
      }),
    );
    expect((await setup.listByBooking('book-1'))[0].uploadedBy).toBeNull();

    datasource.findById.mockResolvedValue(null);
    await expect(setup.findById('x')).resolves.toBeNull();
  });

  it('SHOULD delegate counts, bytes, keys, rename, order AND delete', async () => {
    datasource.countByBookings.mockResolvedValue([{ booking_id: 'b-1', count: 2 }]);
    datasource.bytesByOwner.mockResolvedValue(5);
    datasource.existingStorageKeys.mockResolvedValue(['k']);
    datasource.rename.mockResolvedValue(row);
    datasource.delete.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    datasource.count.mockResolvedValue(3);

    await expect(setup.countByBookings(['b-1'])).resolves.toEqual(new Map([['b-1', 2]]));
    await expect(setup.bytesByOwner(OwnerType.USER, 'u-1')).resolves.toBe(5);
    await expect(setup.findExistingStorageKeys(['k'])).resolves.toEqual(new Set(['k']));
    await expect(setup.countByBooking('b-1')).resolves.toBe(3);
    await setup.rename('att-1', 'Novo');
    await setup.reorder('b-1', ['a']);
    await expect(setup.delete('att-1')).resolves.toEqual(expect.objectContaining({ id: 'att-1' }));
    await expect(setup.delete('att-2')).resolves.toBeNull();

    expect(datasource.setOrder).toHaveBeenCalledWith('b-1', ['a']);
  });

  it('SHOULD insert with the snake case columns', async () => {
    datasource.insert.mockResolvedValue(row);

    await setup.insert({
      bookingId: 'book-1',
      contentType: 'image/jpeg',
      extension: 'jpg',
      height: 10,
      id: 'att-1',
      name: 'Recibo',
      sha256: 'a'.repeat(64),
      sizeBytes: 100,
      storageKey: 'k',
      thumbKey: 'k.thumb.webp',
      thumbSizeBytes: 10,
      tripId: 'trip-1',
      uploadedBy: 'u-1',
      width: 20,
    });

    expect(datasource.insert).toHaveBeenCalledWith(
      expect.objectContaining({ booking_id: 'book-1', size_bytes: 100, uploaded_by: 'u-1' }),
    );
  });

  it('SHOULD lock the trip, THEN the owner files, inside one transaction', async () => {
    const order: string[] = [];

    datasource.lockTrip.mockImplementation(async () => order.push('trip'));
    datasource.lockOwnerFiles.mockImplementation(async () => order.push('owner'));

    await setup.withUploadLock('trip-1', OwnerType.USER, 'u-1', async () => order.push('work'));

    expect(order).toEqual(['trip', 'owner', 'work']);
    expect(db.runInTransaction).toHaveBeenCalledTimes(1);
  });
});
