import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';

import { setup, spies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('GetTripByIdUseCase', () => {
  it('SHOULD return the view with the suggestion of the day', async () => {
    spies.findById.mockResolvedValue(tripFixture({ startDate: '2027-04-01' }));

    const view = await setup.execute({
      accessibleOwners: owners,
      id: 'trip-1',
      today: '2027-04-05',
    });

    expect(view).toMatchObject({ readOnly: false, suggestedStatus: 'IN_PROGRESS' });
  });

  it('SHOULD answer 404 for an unreadable trip AND 400 for a malformed day', async () => {
    spies.findById.mockResolvedValue(null);

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', today: '2027-04-05' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', today: 'yesterday' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
