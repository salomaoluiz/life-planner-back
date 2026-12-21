import { NotFoundException } from '@nestjs/common';

import { owners, repositories, setup, TODAY } from './index.mocks';

const base = { accessibleOwners: owners, id: 'financing-1', today: TODAY, userId: 'user-1' };

it('SHOULD update the passed fields only AND sync the item (AC 14)', async () => {
  await setup.execute({ ...base, rateValue: 2 });

  expect(repositories.financing.updateFinancing).toHaveBeenCalledWith(
    'financing-1',
    expect.objectContaining({ installments: undefined, name: undefined, rateValue: 2 }),
  );
  expect(repositories.state.sync).toHaveBeenCalledTimes(1);
  expect(repositories.accounts.findAccountById).not.toHaveBeenCalled();
});

it('SHOULD validate the account and category only when they change', async () => {
  await setup.execute({ ...base, accountId: 'account-2' });
  expect(repositories.accounts.findAccountById).toHaveBeenCalledWith('account-2');

  repositories.accounts.findAccountById.mockResolvedValue(undefined);
  await expect(setup.execute({ ...base, accountId: 'account-3' })).rejects.toMatchObject({
    response: { code: 'FINANCING_ACCOUNT_INVALID' },
  });
});

it('SHOULD recompute the installments from a monthly amortization AND check the first month', async () => {
  await setup.execute({ ...base, monthlyAmortization: 200000 });
  expect(repositories.financing.updateFinancing).toHaveBeenCalledWith(
    'financing-1',
    expect.objectContaining({ installments: 20 }),
  );

  await expect(setup.execute({ ...base, startMonth: '2030-01' })).rejects.toThrow();
  await setup.execute({ ...base, startMonth: '2027-03' });
});

it('SHOULD archive and reactivate', async () => {
  await setup.execute({ ...base, archived: true });
  expect(repositories.financing.updateFinancing).toHaveBeenLastCalledWith(
    'financing-1',
    expect.objectContaining({ archivedAt: expect.any(Date) }),
  );

  await setup.execute({ ...base, archived: false });
  expect(repositories.financing.updateFinancing).toHaveBeenLastCalledWith(
    'financing-1',
    expect.objectContaining({ archivedAt: null }),
  );
});

it('SHOULD answer 404 for a financing the caller cannot read', async () => {
  repositories.financing.findFinancingById.mockResolvedValue(undefined);

  await expect(setup.execute({ ...base })).rejects.toBeInstanceOf(NotFoundException);
});
