import { tripRepositorySpies } from '@finance/domain/entity/mocks/TripLink.fixture';

import { CountTripRowsUseCase } from './index';

it('SHOULD count the rows linked to the trip (spec 144 rule 15)', async () => {
  const repository = tripRepositorySpies();
  repository.countRows.mockResolvedValue(9);

  await expect(
    new CountTripRowsUseCase(repository as never).execute({ tripId: 't1' }),
  ).resolves.toBe(9);
  expect(repository.countRows).toHaveBeenCalledWith('t1');
});
