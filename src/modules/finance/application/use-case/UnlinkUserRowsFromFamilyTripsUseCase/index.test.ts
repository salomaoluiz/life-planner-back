import { tripRepositorySpies } from '@finance/domain/entity/mocks/TripLink.fixture';

import { UnlinkUserRowsFromFamilyTripsUseCase } from './index';

it('SHOULD clear the personal links of the member who left (spec 144 section 4)', async () => {
  const repository = tripRepositorySpies();
  repository.unlinkUserFromFamilyTrips.mockResolvedValue(4);

  await expect(
    new UnlinkUserRowsFromFamilyTripsUseCase(repository as never).execute({
      familyId: 'fam-1',
      userId: 'user-2',
    }),
  ).resolves.toBe(4);
  expect(repository.unlinkUserFromFamilyTrips).toHaveBeenCalledWith('user-2', 'fam-1');
});
