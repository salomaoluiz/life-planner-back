import { BadRequestException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { RenameBookingAttachmentUseCase } from './index';

const trips = tripRepositorySpies();
const attachments = attachmentRepositorySpies();
const setup = new RenameBookingAttachmentUseCase(trips as never, attachments as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  attachments.findById.mockResolvedValue(attachmentFixture());
  attachments.rename.mockResolvedValue(attachmentFixture({ name: 'Ingresso Torre de Belém' }));
});

describe('RenameBookingAttachmentUseCase', () => {
  it('SHOULD rename with the trimmed name AND return before and after', async () => {
    const result = await setup.execute({
      accessibleOwners: owners,
      id: 'att-1',
      name: '  Ingresso Torre de Belém ',
    });

    expect(attachments.rename).toHaveBeenCalledWith('att-1', 'Ingresso Torre de Belém');
    expect(result.before.name).toBe('Recibo bagagem');
    expect(result.after.name).toBe('Ingresso Torre de Belém');
  });

  it('SHOULD answer 400, 404 AND 422 (archived)', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'att-1', name: 'a/b' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      setup.execute({
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-1' }],
        id: 'att-1',
        name: 'x',
      }),
    ).rejects.toMatchObject({ status: 422 });

    attachments.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'att-1', name: 'x' }),
    ).rejects.toThrow(NotFoundException);
  });
});
