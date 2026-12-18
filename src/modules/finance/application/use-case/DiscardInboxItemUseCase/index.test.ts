import { ConflictException, NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function base(overrides: Record<string, unknown> = {}) {
  return {
    accessibleOwners: mocks.accessibleOwners,
    id: mocks.openItem.id,
    userId: mocks.personal.ownerId,
    ...overrides,
  };
}

it('SHOULD mark an OPEN item DISCARDED with who, when AND its amount (spec 165 FR 8/9)', async () => {
  const result = await setup.execute(base());

  expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledWith(mocks.openItem.id, {
    discardedAmount: mocks.openItem.amount,
    discardedAt: expect.any(Date),
    discardedBy: mocks.personal.ownerId,
    status: 'DISCARDED',
  });
  expect(result).toBe(mocks.discardedItem);
});

it('SHOULD answer 404 WHEN the item is missing or belongs to an owner the caller cannot read', async () => {
  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce(undefined);

  await expect(setup.execute(base())).rejects.toThrow(NotFoundException);

  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
    ...mocks.openItem,
    owner: OwnerType.FAMILY,
    ownerId: 'other-family',
  });

  await expect(setup.execute(base())).rejects.toThrow(NotFoundException);
  expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
});

it('SHOULD answer 422 WHEN the item belongs to an archived family (spec 165 FR 17)', async () => {
  mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
    ...mocks.openItem,
    owner: OwnerType.FAMILY,
    ownerId: mocks.archivedFamily.ownerId,
  });

  await expect(setup.execute(base())).rejects.toMatchObject({
    message: 'Family is archived',
    status: 422,
  });
  expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
});

it.each(['RECORDED', 'DISCARDED'] as const)(
  'SHOULD answer 409 INBOX_ITEM_NOT_OPEN WHEN the item is %s',
  async (status) => {
    mocks.inboxRepository.findInboxItemById.mockResolvedValueOnce({
      ...mocks.openItem,
      status,
    });

    const error = await setup.execute(base()).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'INBOX_ITEM_NOT_OPEN',
      statusCode: 409,
    });
    expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
  },
);
