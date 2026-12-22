import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD count the OPEN items of every readable non-archived owner WHEN ownerIds is absent', async () => {
  await expect(setup.execute({ accessibleOwners: mocks.accessibleOwners })).resolves.toBe(3);
  expect(mocks.inboxRepository.countOpenInboxItems).toHaveBeenCalledWith([
    mocks.personal,
    mocks.family,
  ]);
});

it('SHOULD count only the requested readable owners', async () => {
  await expect(
    setup.execute({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: [mocks.personal.ownerId, 'other-owner'],
    }),
  ).resolves.toBe(3);
  expect(mocks.inboxRepository.countOpenInboxItems).toHaveBeenCalledWith([mocks.personal]);
});

it('SHOULD answer 0 WITHOUT a query WHEN no owner is readable', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, ownerIds: ['other-owner'] }),
  ).resolves.toBe(0);
  expect(mocks.inboxRepository.countOpenInboxItems).not.toHaveBeenCalled();
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({} as never)).rejects.toThrow(ValidationError);
});

it('SHOULD recalculate the goal items of the owners before counting (spec 168 FR 17)', async () => {
  await setup.execute({ accessibleOwners: mocks.accessibleOwners });

  expect(mocks.goalItemsGate.run).toHaveBeenCalledWith([mocks.personal, mocks.family]);
});
