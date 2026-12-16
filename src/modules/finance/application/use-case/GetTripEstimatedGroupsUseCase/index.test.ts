import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetTripEstimatedGroupsUseCase } from './index';

const repository = { findEstimatedRows: jest.fn() };
const useCase = new GetTripEstimatedGroupsUseCase(repository as never);

it('SHOULD group the rows the user writes AND count every owner in anyCount', async () => {
  repository.findEstimatedRows.mockResolvedValue([
    {
      accountId: 'acc-1',
      accountName: 'Checking',
      card: null,
      date: '2027-03-01',
      description: 'Dinner',
      fxRate: null,
      id: 'r1',
      invoiceMonth: null,
      invoicePaid: false,
      originalAmount: 1000,
      originalCurrency: 'EUR',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      userId: 'user-1',
      value: 6200,
    },
    {
      accountId: 'acc-2',
      accountName: 'Other',
      card: null,
      date: '2027-03-01',
      description: 'Taxi',
      fxRate: null,
      id: 'r2',
      invoiceMonth: null,
      invoicePaid: false,
      originalAmount: 500,
      originalCurrency: 'EUR',
      owner: OwnerType.USER,
      ownerId: 'user-2',
      userId: 'user-2',
      value: 3100,
    },
  ]);

  const result = await useCase.execute({
    accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
    today: '2027-03-10',
    tripId: 'trip-1',
    userId: 'user-1',
  });

  expect(result).toMatchObject({ anyCount: 2, count: 1, othersCount: 1 });
  expect(result.groups.map((group) => group.key)).toEqual(['ACCOUNT:acc-1']);
});
