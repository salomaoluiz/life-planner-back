import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { DeleteBookingAttachmentUseCase } from './index';

const trips = tripRepositorySpies();
const attachments = attachmentRepositorySpies();
const setup = new DeleteBookingAttachmentUseCase(trips as never, attachments as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  attachments.findById.mockResolvedValue(attachmentFixture());
});

describe('DeleteBookingAttachmentUseCase', () => {
  it('SHOULD delete the row AND return both keys', async () => {
    await expect(setup.execute({ accessibleOwners: owners, id: 'att-1' })).resolves.toEqual({
      storageKeys: ['travel/bookings/2027/01/att-1', 'travel/bookings/2027/01/att-1.thumb.webp'],
    });
    expect(attachments.delete).toHaveBeenCalledWith('att-1');
  });

  it('SHOULD return only the original key of a PDF', async () => {
    attachments.findById.mockResolvedValue(attachmentFixture({ thumbKey: null }));

    await expect(setup.execute({ accessibleOwners: owners, id: 'att-1' })).resolves.toEqual({
      storageKeys: ['travel/bookings/2027/01/att-1'],
    });
  });

  it('SHOULD answer 404 AND 422 (archived)', async () => {
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        id: 'att-1',
      }),
    ).rejects.toMatchObject({ status: 422 });

    attachments.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });
});
