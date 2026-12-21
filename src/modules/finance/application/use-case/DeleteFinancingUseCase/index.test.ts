import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { owners, repositories, setup, TODAY } from './index.mocks';

it('SHOULD delete a readable financing', async () => {
  await setup.execute({ accessibleOwners: owners, id: 'financing-1', today: TODAY });

  expect(repositories.financing.deleteFinancing).toHaveBeenCalledWith('financing-1');
});

it('SHOULD refuse a missing financing AND an archived family', async () => {
  await expect(
    setup.execute({
      accessibleOwners: [{ ...owners[0], archived: true }],
      id: 'financing-1',
      today: TODAY,
    }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);

  repositories.financing.findFinancingById.mockResolvedValue(undefined);
  await expect(
    setup.execute({ accessibleOwners: owners, id: 'x', today: TODAY }),
  ).rejects.toBeInstanceOf(NotFoundException);
  expect(repositories.financing.deleteFinancing).not.toHaveBeenCalled();
});
