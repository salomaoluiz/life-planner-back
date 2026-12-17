import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindTripUnpaidRowsUseCase } from './index';

const repository = { findUnpaidRows: jest.fn() };
const useCase = new FindTripUnpaidRowsUseCase(repository as never);

it('SHOULD keep only the rows of owners the user reads', async () => {
  repository.findUnpaidRows.mockResolvedValue([
    {
      date: '2027-03-01',
      description: 'Tax',
      id: 'a',
      owner: 'USER',
      ownerId: 'user-1',
      value: 900,
    },
    {
      date: '2027-03-01',
      description: 'Gift',
      id: 'b',
      owner: 'USER',
      ownerId: 'user-2',
      value: 100,
    },
  ]);

  const rows = await useCase.execute({
    accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
    today: '2027-03-10',
    tripId: 'trip-1',
  });

  expect(rows).toEqual([{ date: '2027-03-01', description: 'Tax', id: 'a', value: 900 }]);
  expect(repository.findUnpaidRows).toHaveBeenCalledWith('trip-1', '2027-03-10');
});
