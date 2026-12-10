import { BadRequestException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { bookings, images, setup, storage, trips } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(100)]);
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(20),
]);

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  bookings.findById.mockResolvedValue(bookingFixture());
});

describe('PrepareBookingAttachmentUseCase', () => {
  it('SHOULD store a PDF as sent, without thumbnail, named after the file', async () => {
    const result = await setup.execute({
      accessibleOwners: owners,
      bookingId: 'book-1',
      buffer: pdf,
      fileName: 'boarding-ana.pdf',
    });

    expect(result).toMatchObject({
      contentType: 'application/pdf',
      extension: 'pdf',
      name: 'boarding-ana',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      sizeBytes: pdf.length,
      thumbKey: null,
      thumbSizeBytes: 0,
      tripId: 'trip-1',
    });
    expect(result.storageKey).toMatch(/^travel\/bookings\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/);
    expect(storage.put).toHaveBeenCalledTimes(1);
  });

  it('SHOULD store the PROCESSED image AND its thumbnail, with the type from the bytes', async () => {
    images.process.mockResolvedValue({
      buffer: Buffer.alloc(500),
      contentType: 'image/png',
      height: 10,
      width: 20,
    });
    images.thumbnail.mockResolvedValue(Buffer.alloc(40));

    const result = await setup.execute({
      accessibleOwners: owners,
      bookingId: 'book-1',
      buffer: png,
      fileName: 'voucher.pdf',
      name: ' Ingresso ',
    });

    expect(result).toMatchObject({
      extension: 'png',
      height: 10,
      name: 'Ingresso',
      sizeBytes: 500,
      thumbSizeBytes: 40,
      width: 20,
    });
    expect(result.thumbKey).toBe(`${result.storageKey}.thumb.webp`);
    expect(images.process).toHaveBeenCalledWith(png, { maxSide: 2400 });
    expect(storage.put).toHaveBeenCalledTimes(2);
  });

  it('SHOULD refuse an unknown type (422), a tiny PDF AND an unreadable image without writing', async () => {
    const base = { accessibleOwners: owners, bookingId: 'book-1' };

    await expect(
      setup.execute({ ...base, buffer: Buffer.from('MZ-not-allowed-file') }),
    ).rejects.toMatchObject({ response: { code: 'ATTACHMENT_TYPE_NOT_ALLOWED' }, status: 422 });
    await expect(setup.execute({ ...base, buffer: Buffer.from('%PDF-') })).rejects.toMatchObject({
      response: { code: 'ATTACHMENT_UNREADABLE' },
    });

    images.process.mockRejectedValue(new Error('bad image'));
    await expect(setup.execute({ ...base, buffer: png })).rejects.toMatchObject({
      response: { code: 'ATTACHMENT_UNREADABLE' },
    });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('SHOULD delete both keys WHEN a storage write fails', async () => {
    images.process.mockResolvedValue({
      buffer: Buffer.alloc(5),
      contentType: 'image/png',
      height: 1,
      width: 1,
    });
    images.thumbnail.mockResolvedValue(Buffer.alloc(5));
    storage.put.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('disk full'));

    await expect(
      setup.execute({ accessibleOwners: owners, bookingId: 'book-1', buffer: png }),
    ).rejects.toThrow('disk full');
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('SHOULD answer 404, 422 (archived) AND 400 (bad name)', async () => {
    const base = { bookingId: 'book-1', buffer: pdf };

    await expect(setup.execute({ ...base, accessibleOwners: [] })).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(setup.execute({ ...base, accessibleOwners: owners, name: 'a/b' })).rejects.toThrow(
      BadRequestException,
    );

    bookings.findById.mockResolvedValue(null);
    await expect(setup.execute({ ...base, accessibleOwners: owners })).rejects.toThrow(
      NotFoundException,
    );
  });
});
