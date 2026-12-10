import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('DeleteTripUseCase', () => {
  it('SHOULD delete a readable trip', async () => {
    spies.findById.mockResolvedValue(tripFixture());

    spies.deleteById.mockResolvedValue(['k1']);

    await expect(setup.execute({ accessibleOwners: owners, id: 'trip-1' })).resolves.toEqual({
      storageKeys: ['k1'],
    });

    expect(spies.deleteById).toHaveBeenCalledWith('trip-1');
  });

  it('SHOULD answer 404 for an unreadable trip AND 422 for an archived family', async () => {
    spies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    spies.findById.mockResolvedValueOnce(
      tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(setup.execute({ accessibleOwners: owners, id: 'trip-1' })).rejects.toMatchObject({
      status: 422,
    });
    expect(spies.deleteById).not.toHaveBeenCalled();
  });
});
