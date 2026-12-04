import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('GetGuestSuggestionsUseCase', () => {
  it('SHOULD ask for up to 10 names of the owner by the trimmed prefix', async () => {
    spies.findGuestNames.mockResolvedValue(['Marta']);

    await expect(
      setup.execute({ accessibleOwners: owners, ownerId: 'user-1', q: ' Mar ' }),
    ).resolves.toEqual(['Marta']);
    expect(spies.findGuestNames).toHaveBeenCalledWith('USER', 'user-1', 'Mar', 10);
  });

  it('SHOULD treat a missing q as empty AND answer 403 for an unreadable owner', async () => {
    spies.findGuestNames.mockResolvedValue([]);
    await setup.execute({ accessibleOwners: owners, ownerId: 'user-1' });

    expect(spies.findGuestNames).toHaveBeenCalledWith('USER', 'user-1', '', 10);
    await expect(
      setup.execute({ accessibleOwners: owners, ownerId: 'nobody' }),
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});
