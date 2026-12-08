import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  attachmentFixture,
  attachmentRepositorySpies,
} from '@travel/domain/entity/mocks/attachment.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { SignAttachmentLinkUseCase } from './index';

const trips = tripRepositorySpies();
const attachments = attachmentRepositorySpies();
const signer = { sign: jest.fn(() => 'the-sig'), verify: jest.fn() };
const setup = new SignAttachmentLinkUseCase(
  trips as never,
  attachments as never,
  signer as never,
  { fileUrlTtlSeconds: 300 } as never,
);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

beforeEach(() => {
  jest.clearAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  attachments.findById.mockResolvedValue(attachmentFixture());
});

describe('SignAttachmentLinkUseCase', () => {
  it('SHOULD sign a 5 minute link with the defaults inline/original', async () => {
    const before = Date.now();
    const link = await setup.execute({ accessibleOwners: owners, id: 'att-1', userId: 'user-1' });

    expect(link.url).toContain('/attachments/att-1/file?');
    expect(link.url).toContain('disposition=inline');
    expect(link.url).toContain('variant=original');
    expect(link.url).toContain('sig=the-sig');
    expect(link.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 299_000);
    expect(link.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 301_000);
  });

  it('SHOULD answer 404 for a missing attachment AND for an unreadable trip', async () => {
    await expect(
      setup.execute({ accessibleOwners: [], id: 'att-1', userId: 'user-1' }),
    ).rejects.toThrow(NotFoundException);

    attachments.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', userId: 'user-1' }),
    ).rejects.toThrow(NotFoundException);
  });
});
