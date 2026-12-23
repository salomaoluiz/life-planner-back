import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { owners, repositories, setup, TODAY } from './index.mocks';

const form = {
  accessibleOwners: owners,
  accountId: 'account-1',
  categoryId: 'category-1',
  fees: [{ amount: 8730, name: 'Admin' }],
  installments: 119,
  name: ' Apartment ',
  owner: owners[0].owner,
  ownerId: 'user-1',
  paymentDay: 10,
  principal: 17850000,
  rateUnit: 'YEAR' as const,
  rateValue: 10.5,
  startMonth: '2027-01',
  today: TODAY,
  userId: 'user-1',
};

it('SHOULD create the financing and sync its item', async () => {
  const state = await setup.execute(form);

  expect(repositories.financing.createFinancing).toHaveBeenCalledWith(
    expect.objectContaining({ installments: 119, name: 'Apartment', principal: 17850000 }),
  );
  expect(repositories.state.sync).toHaveBeenCalledWith(expect.anything(), TODAY, 'pt-BR');
  expect(state.financing.id).toBe('financing-1');
});

it('SHOULD derive the installments from the monthly amortization (AC 2)', async () => {
  await setup.execute({ ...form, installments: undefined, monthlyAmortization: 150000 });

  expect(repositories.financing.createFinancing).toHaveBeenCalledWith(
    expect.objectContaining({ installments: 119 }),
  );
});

it.each([
  ['both terms', { monthlyAmortization: 150000 }],
  ['no term', { installments: undefined }],
  ['a monthly rate above 20', { rateUnit: 'MONTH' as const, rateValue: 21 }],
  ['more than 4 decimals', { rateValue: 1.23456 }],
  ['a principal above the limit', { principal: 10000000001 }],
])('SHOULD refuse %s with a validation error', async (_name, override) => {
  await expect(setup.execute({ ...form, ...override })).rejects.toThrow();
});

it('SHOULD refuse a term above 600 derived from the amortization', async () => {
  await expect(
    setup.execute({ ...form, installments: undefined, monthlyAmortization: 10000 }),
  ).rejects.toMatchObject({ response: { code: 'FINANCING_TERM_INVALID' } });
});

it('SHOULD refuse a first month more than 12 before or 24 after the current one', async () => {
  await expect(setup.execute({ ...form, startMonth: '2025-12' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
  await expect(setup.execute({ ...form, startMonth: '2029-02' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
  await expect(setup.execute({ ...form, startMonth: '2026-01' })).resolves.toBeDefined();
});

it('SHOULD refuse an installment that does not fit a transaction value', async () => {
  await expect(
    setup.execute({ ...form, installments: 1, principal: 3000000000 }),
  ).rejects.toMatchObject({ response: { code: 'FINANCING_TERM_INVALID' } });
});

it('SHOULD refuse an owner the caller cannot read, an archived family AND invalid targets', async () => {
  await expect(setup.execute({ ...form, ownerId: 'other' })).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  await expect(
    setup.execute({ ...form, accessibleOwners: [{ ...owners[0], archived: true }] }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);

  repositories.accounts.findAccountById.mockResolvedValue(undefined);
  await expect(setup.execute(form)).rejects.toMatchObject({
    response: { code: 'FINANCING_ACCOUNT_INVALID' },
  });
});

describe('fixed installment (spec 171)', () => {
  const fixedForm = {
    ...form,
    installmentAmount: 300000,
    installments: undefined,
  };

  it('SHOULD store the amount, the months computed now AND the REDUCE_TERM default (AC 1)', async () => {
    await setup.execute(fixedForm);

    expect(repositories.financing.createFinancing).toHaveBeenCalledWith(
      expect.objectContaining({
        amortizationMode: 'REDUCE_TERM',
        installmentAmount: 300000,
        installments: 87,
        termKind: 'FIXED_INSTALLMENT',
      }),
    );
  });

  it('SHOULD refuse an amount under the minimum with the minimum in the body (AC 2)', async () => {
    await expect(setup.execute({ ...fixedForm, installmentAmount: 157870 })).rejects.toMatchObject({
      response: { code: 'FINANCING_INSTALLMENT_TOO_LOW', minimum: 157871 },
    });
    // At the minimum the amount is not "too low"; it only fails the 600 months limit.
    await expect(setup.execute({ ...fixedForm, installmentAmount: 157871 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    expect(repositories.financing.createFinancing).not.toHaveBeenCalled();
  });

  it('SHOULD refuse more than one term field AND an amount above the limit', async () => {
    await expect(setup.execute({ ...fixedForm, installments: 119 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    await expect(setup.execute({ ...fixedForm, installmentAmount: 10000000001 })).rejects.toThrow();
  });

  it('SHOULD accept an amount that pays the financing off in one installment', async () => {
    await setup.execute({ ...fixedForm, installmentAmount: 20000000, principal: 100000 });

    expect(repositories.financing.createFinancing).toHaveBeenCalledWith(
      expect.objectContaining({ installments: 1, termKind: 'FIXED_INSTALLMENT' }),
    );
  });
});
