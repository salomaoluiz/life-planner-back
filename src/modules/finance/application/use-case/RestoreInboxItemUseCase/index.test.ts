import { ConflictException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function base(overrides: Record<string, unknown> = {}) {
  return { accessibleOwners: mocks.accessibleOwners, id: mocks.discardedItem.id, ...overrides };
}

it('SHOULD bring a DISCARDED item back to OPEN AND clear its discard fields (spec 165 FR 8/15)', async () => {
  const result = await setup.execute(base());

  expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledWith(mocks.discardedItem.id, {
    discardedAmount: null,
    discardedAt: null,
    discardedBy: null,
    status: 'OPEN',
  });
  expect(result).toBe(mocks.openItem);
});

it('SHOULD answer 404 WHEN the item is missing or belongs to an owner the caller cannot read', async () => {
  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(undefined);

  await expect(setup.execute(base())).rejects.toThrow(NotFoundException);

  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
    ...mocks.discardedItem,
    owner: OwnerType.FAMILY,
    ownerId: 'other-family',
  });

  await expect(setup.execute(base())).rejects.toThrow(NotFoundException);
  expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
});

it('SHOULD answer 422 WHEN the item belongs to an archived family (spec 165 FR 17)', async () => {
  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
    ...mocks.discardedItem,
    owner: OwnerType.FAMILY,
    ownerId: mocks.archivedFamily.ownerId,
  });

  await expect(setup.execute(base())).rejects.toMatchObject({
    message: 'Family is archived',
    status: 422,
  });
  expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
});

it.each(['OPEN', 'RECORDED'] as const)(
  'SHOULD answer 409 INBOX_ITEM_NOT_DISCARDED WHEN the item is %s',
  async (status) => {
    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
      ...mocks.discardedItem,
      status,
    });

    const error = await setup.execute(base()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'INBOX_ITEM_NOT_DISCARDED',
      statusCode: 409,
    });
    expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
  },
);
