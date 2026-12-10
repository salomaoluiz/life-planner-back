import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetAttachmentFileUseCase } from './index';

const trips = tripRepositorySpies();
const attachments = attachmentRepositorySpies();
const storage = { getStream: jest.fn() };
const signer = { sign: jest.fn(), verify: jest.fn() };
const logger = { log: jest.fn() };
const setup = new GetAttachmentFileUseCase(
  trips as never,
  attachments as never,
  storage as never,
  signer as never,
  logger as never,
);
const jwt = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
  mode: 'jwt' as const,
};
const signed = { exp: 1999999999, mode: 'signed' as const, sig: 's', userId: 'user-1' };

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  attachments.findById.mockResolvedValue(attachmentFixture());
  storage.getStream.mockResolvedValue({ size: 10, stream: { pipe: jest.fn() } });
  signer.verify.mockReturnValue(true);
});

describe('GetAttachmentFileUseCase', () => {
  it('SHOULD stream the original to a reader of the trip (JWT)', async () => {
    const file = await setup.execute({
      access: jwt,
      disposition: 'inline',
      id: 'att-1',
      variant: 'original',
    });

    expect(file).toMatchObject({ contentType: 'image/jpeg', size: 10 });
    expect(file.exp).toBeUndefined();
    expect(storage.getStream).toHaveBeenCalledWith('travel/bookings/2027/01/att-1');
  });

  it('SHOULD stream the thumbnail as webp for a valid signed link, without a trip read', async () => {
    const file = await setup.execute({
      access: signed,
      disposition: 'inline',
      id: 'att-1',
      variant: 'thumb',
    });

    expect(file).toMatchObject({ contentType: 'image/webp', exp: 1999999999 });
    expect(trips.findById).not.toHaveBeenCalled();
    expect(storage.getStream).toHaveBeenCalledWith('travel/bookings/2027/01/att-1.thumb.webp');
  });

  it('SHOULD answer 403 ATTACHMENT_LINK_INVALID for a bad signature, before reading the row', async () => {
    signer.verify.mockReturnValue(false);

    await expect(
      setup.execute({ access: signed, disposition: 'inline', id: 'att-1', variant: 'original' }),
    ).rejects.toThrow(ForbiddenException);
    expect(attachments.findById).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a deleted row, a PDF thumbnail, an unreadable trip AND a missing file', async () => {
    const original = { disposition: 'inline' as const, id: 'att-1', variant: 'original' as const };

    attachments.findById.mockResolvedValue(null);
    await expect(setup.execute({ ...original, access: signed })).rejects.toThrow(NotFoundException);

    attachments.findById.mockResolvedValue(attachmentFixture({ thumbKey: null }));
    await expect(setup.execute({ ...original, access: jwt, variant: 'thumb' })).rejects.toThrow(
      NotFoundException,
    );

    attachments.findById.mockResolvedValue(attachmentFixture());
    await expect(
      setup.execute({ ...original, access: { accessibleOwners: [], mode: 'jwt' } }),
    ).rejects.toThrow(NotFoundException);

    storage.getStream.mockResolvedValue(null);
    await expect(setup.execute({ ...original, access: jwt })).rejects.toThrow(NotFoundException);
    expect(logger.log).toHaveBeenCalledWith(
      'error',
      expect.any(String),
      expect.objectContaining({ attachmentId: 'att-1' }),
    );
  });
});
