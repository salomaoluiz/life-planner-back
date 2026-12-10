import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';

import { CommitBookingAttachmentUseCase } from './index';

const attachments = attachmentRepositorySpies();
const env = {
  fileOwnerQuotaBytes: 1000,
  tripBookingMaxAttachments: 10,
};
const setup = new CommitBookingAttachmentUseCase(attachments as never, env as never);
const prepared = {
  bookingId: 'book-1',
  contentType: 'image/jpeg',
  extension: 'jpg' as const,
  height: 10,
  id: 'att-1',
  name: 'Recibo',
  owner: OwnerType.FAMILY,
  ownerId: 'fam-1',
  sha256: 'a'.repeat(64),
  sizeBytes: 100,
  storageKey: 'k',
  thumbKey: 'k.thumb.webp',
  thumbSizeBytes: 20,
  tripId: 'trip-1',
  width: 20,
};

beforeEach(() => {
  jest.clearAllMocks();
  attachments.countByBooking.mockResolvedValue(2);
  attachments.bytesByOwner.mockResolvedValue(500);
  attachments.insert.mockResolvedValue(attachmentFixture());
});

describe('CommitBookingAttachmentUseCase', () => {
  it('SHOULD insert under the lock AND report the owner bytes after the upload', async () => {
    const result = await setup.execute({ accessibleOwners: [], prepared, userId: 'user-1' });

    expect(result).toEqual({ item: attachmentFixture(), usedBytes: 620 });
    expect(attachments.withUploadLock).toHaveBeenCalledWith(
      'trip-1',
      OwnerType.FAMILY,
      'fam-1',
      expect.any(Function),
    );
    expect(attachments.insert).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'att-1', uploadedBy: 'user-1' }),
    );
  });

  it('SHOULD refuse the 11th attachment of a booking', async () => {
    attachments.countByBooking.mockResolvedValue(10);

    await expect(
      setup.execute({ accessibleOwners: [], prepared, userId: 'user-1' }),
    ).rejects.toMatchObject({
      response: { code: 'ATTACHMENT_BOOKING_LIMIT', max: 10 },
      status: 422,
    });
    expect(attachments.insert).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an upload that crosses the quota, with the used and the limit', async () => {
    attachments.bytesByOwner.mockResolvedValue(900);

    await expect(
      setup.execute({ accessibleOwners: [], prepared, userId: 'user-1' }),
    ).rejects.toMatchObject({
      response: { code: 'ATTACHMENT_QUOTA_EXCEEDED', limitBytes: 1000, usedBytes: 900 },
      status: 422,
    });
    expect(attachments.insert).not.toHaveBeenCalled();
  });

  it('SHOULD read the quota only AFTER the lock was taken', async () => {
    const order: string[] = [];

    attachments.withUploadLock.mockImplementationOnce(async (_t, _o, _i, work) => {
      order.push('lock');

      return work();
    });
    attachments.bytesByOwner.mockImplementation(async () => {
      order.push('bytes');

      return 0;
    });

    await setup.execute({ accessibleOwners: [], prepared, userId: 'user-1' });

    expect(order).toEqual(['lock', 'bytes']);
  });
});
