import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { owners, repositories, setup } from './index.mocks';

const item = {
  goalId: 'goal-1',
  owner: owners[0].owner,
  ownerId: 'user-1',
  source: 'GOAL',
  status: 'OPEN',
};
const input = { accessibleOwners: owners, id: 'item-1' };
function code(value: string) {
  return expect.objectContaining({ response: expect.objectContaining({ code: value }) });
}

beforeEach(() => {
  repositories.inbox.findInboxItemById.mockResolvedValue(item);
});

it('SHOULD return the goal of an OPEN GOAL item for a transfer, a BUY or an unspecified write', async () => {
  await expect(setup.execute(input)).resolves.toBe('goal-1');
  await expect(setup.execute({ ...input, operation: 'BUY' })).resolves.toBe('goal-1');
  await expect(setup.execute({ ...input, operation: 'TRANSFER' })).resolves.toBe('goal-1');
});

it('SHOULD refuse an operation that is not a BUY (422 INBOX_ITEM_KIND_MISMATCH)', async () => {
  await expect(setup.execute({ ...input, operation: 'OTHER' })).rejects.toEqual(
    code('INBOX_ITEM_KIND_MISMATCH'),
  );
  await expect(setup.execute({ ...input, operation: 'OTHER' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
});

it('SHOULD refuse an item of another source AND a closed item (INBOX_ITEM_NOT_OPEN)', async () => {
  repositories.inbox.findInboxItemById.mockResolvedValue({ ...item, goalId: null, source: 'API' });
  await expect(setup.execute(input)).rejects.toEqual(code('INBOX_ITEM_KIND_MISMATCH'));

  repositories.inbox.findInboxItemById.mockResolvedValue({ ...item, status: 'RECORDED' });
  await expect(setup.execute(input)).rejects.toEqual(code('INBOX_ITEM_NOT_OPEN'));
  await expect(setup.execute(input)).rejects.toBeInstanceOf(ConflictException);
});

it('SHOULD answer 404 for an unknown or unreadable item AND 422 on an archived family', async () => {
  repositories.inbox.findInboxItemById.mockResolvedValue(undefined);
  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

  repositories.inbox.findInboxItemById.mockResolvedValue({ ...item, ownerId: 'other' });
  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

  repositories.inbox.findInboxItemById.mockResolvedValue(item);
  await expect(
    setup.execute({ ...input, accessibleOwners: [{ ...owners[0], archived: true }] }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
});
