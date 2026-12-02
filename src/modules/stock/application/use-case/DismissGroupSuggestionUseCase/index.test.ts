import { ForbiddenException } from '@nestjs/common';

import { mocks, setup } from './index.mocks';

const key = 'b'.repeat(32);

it('SHOULD store the dismissal of the group key for the owner', async () => {
  await setup.execute({ accessibleOwners: mocks.accessibleOwners, key, ownerId: 'user-id' });

  expect(mocks.brands.dismissGroup).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId: 'user-id' }),
    key,
  );
});

it('SHOULD answer 403 for an unknown owner AND 422 for an archived family', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, key, ownerId: 'stranger' }),
  ).rejects.toThrow(ForbiddenException);
  await expect(
    setup.execute({ accessibleOwners: mocks.archivedOwners, key, ownerId: 'family-id' }),
  ).rejects.toMatchObject({ status: 422 });
});

it('SHOULD refuse a malformed key', async () => {
  await expect(
    setup.execute({ accessibleOwners: mocks.accessibleOwners, key: 'xyz', ownerId: 'user-id' }),
  ).rejects.toThrow();
});
