import { NotFoundException } from '@nestjs/common';

import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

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

describe('fixed installment (spec 171)', () => {
  const apartment = buildFinancing({
    fees: [{ amount: 8730, id: 'fee-1', name: 'Admin' }],
    installmentAmount: 300000,
    installments: 87,
    principal: 17850000,
    rateUnit: 'YEAR',
    rateValue: 10.5,
    termKind: 'FIXED_INSTALLMENT',
  });

  beforeEach(() => {
    repositories.financing.findFinancingById.mockResolvedValue(apartment);
  });

  it('SHOULD keep the amount when the rate changes AND recompute the months (AC 10)', async () => {
    await setup.execute({ ...base, rateValue: 12 });

    expect(repositories.financing.updateFinancing).toHaveBeenCalledWith(
      'financing-1',
      expect.objectContaining({
        installmentAmount: undefined,
        installments: expect.any(Number),
        termKind: undefined,
      }),
    );
    expect(repositories.financing.updateFinancing.mock.calls[0][1].installments).toBeGreaterThan(
      87,
    );
  });

  it('SHOULD refuse a rate that makes the amount fall below the new minimum (AC 10)', async () => {
    await expect(setup.execute({ ...base, rateValue: 100 })).rejects.toMatchObject({
      response: { code: 'FINANCING_INSTALLMENT_TOO_LOW' },
    });
    expect(repositories.financing.updateFinancing).not.toHaveBeenCalled();
  });

  it('SHOULD change the amount AND switch back to SAC', async () => {
    await setup.execute({ ...base, installmentAmount: 350000 });
    expect(repositories.financing.updateFinancing).toHaveBeenLastCalledWith(
      'financing-1',
      expect.objectContaining({ installmentAmount: 350000, installments: 70 }),
    );

    await setup.execute({ ...base, installments: 60 });
    expect(repositories.financing.updateFinancing).toHaveBeenLastCalledWith(
      'financing-1',
      expect.objectContaining({ installmentAmount: null, installments: 60, termKind: 'SAC' }),
    );
  });

  it('SHOULD turn a SAC financing into a fixed one AND refuse two term fields', async () => {
    repositories.financing.findFinancingById.mockResolvedValue(
      buildFinancing({
        fees: [{ amount: 8730, id: 'fee-1', name: 'Admin' }],
        principal: 17850000,
        rateUnit: 'YEAR',
        rateValue: 10.5,
      }),
    );
    await setup.execute({ ...base, installmentAmount: 300000 });
    expect(repositories.financing.updateFinancing).toHaveBeenLastCalledWith(
      'financing-1',
      expect.objectContaining({
        installmentAmount: 300000,
        installments: 87,
        termKind: 'FIXED_INSTALLMENT',
      }),
    );

    await expect(
      setup.execute({ ...base, installmentAmount: 300000, installments: 10 }),
    ).rejects.toMatchObject({ response: { code: 'FINANCING_TERM_INVALID' } });
  });
});
