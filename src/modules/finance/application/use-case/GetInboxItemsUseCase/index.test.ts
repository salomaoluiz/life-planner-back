import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD read the OPEN items of every readable non-archived owner WHEN ownerIds is absent', async () => {
  mocks.inboxRepository.findOpenInboxItems.mockResolvedValueOnce([mocks.inboxItem]);

  await expect(setup.execute({ accessibleOwners: mocks.accessibleOwners })).resolves.toEqual([
    mocks.inboxItem,
  ]);
  expect(mocks.inboxRepository.findOpenInboxItems).toHaveBeenCalledWith([
    mocks.personal,
    mocks.family,
  ]);
});

it('SHOULD keep an archived family WHEN it is asked by ownerId (list is read only, spec 165 FR 17)', async () => {
  await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    ownerIds: [mocks.archivedFamily.ownerId],
  });

  expect(mocks.inboxRepository.findOpenInboxItems).toHaveBeenCalledWith([mocks.archivedFamily]);
});

it('SHOULD read nothing WHEN no owner is readable', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, ownerIds: ['other-owner'] }),
  ).resolves.toEqual([]);
  expect(mocks.inboxRepository.findOpenInboxItems).not.toHaveBeenCalled();
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({} as never)).rejects.toThrow(ValidationError);
});

it('SHOULD recalculate the goal items of the owners before reading (spec 168 FR 17)', async () => {
  await setup.execute({ accessibleOwners: mocks.accessibleOwners });

  expect(mocks.goalItemsGate.run).toHaveBeenCalledWith([mocks.personal, mocks.family]);
  expect(mocks.goalItemsGate.run.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.inboxRepository.findOpenInboxItems.mock.invocationCallOrder[0],
  );
});
