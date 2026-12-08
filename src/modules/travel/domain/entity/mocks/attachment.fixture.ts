import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';

export function attachmentFixture(
  overrides: Partial<TripBookingAttachmentEntity> = {},
): TripBookingAttachmentEntity {
  return {
    bookingId: 'book-1',
    contentType: 'image/jpeg',
    createdAt: new Date('2027-01-10T14:02:11.000Z'),
    extension: 'jpg',
    height: 1800,
    id: 'att-1',
    name: 'Recibo bagagem',
    position: 0,
    sha256: 'a'.repeat(64),
    sizeBytes: 1258291,
    storageKey: 'travel/bookings/2027/01/att-1',
    thumbKey: 'travel/bookings/2027/01/att-1.thumb.webp',
    thumbSizeBytes: 9000,
    tripId: 'trip-1',
    uploadedBy: { id: 'user-1', name: 'Ana' },
    width: 2400,
    ...overrides,
  };
}
export function attachmentRepositorySpies() {
  return {
    bytesByOwner: jest.fn(),
    countByBooking: jest.fn(),
    countByBookings: jest.fn(),
    delete: jest.fn(),
    findById: jest.fn(),
    findExistingStorageKeys: jest.fn(),
    insert: jest.fn(),
    listByBooking: jest.fn(),
    rename: jest.fn(),
    reorder: jest.fn(),
    // Runs the work straight away, as the real repository does inside its transaction.
    withUploadLock: jest.fn(
      async (_trip: string, _owner: string, _ownerId: string, work: () => Promise<unknown>) =>
        work(),
    ),
  };
}
