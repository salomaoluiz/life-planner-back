import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetTripIofPaidUseCase } from './index';

it('SHOULD sum the IOF of the rows of the readable owners', async () => {
  const repository = { sumIof: jest.fn().mockResolvedValue(3184) };
  const useCase = new GetTripIofPaidUseCase(repository as never);

  expect(
    await useCase.execute({
      accessibleOwners: [{ archived: false, owner: OwnerType.USER, ownerId: 'user-1' }],
      tripId: 'trip-1',
    }),
  ).toBe(3184);
  expect(repository.sumIof).toHaveBeenCalledWith('trip-1', [{ owner: 'USER', ownerId: 'user-1' }]);
});
