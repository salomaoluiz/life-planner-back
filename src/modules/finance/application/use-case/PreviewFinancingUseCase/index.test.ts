import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';

import { owners, setup, TODAY } from './index.mocks';

const form = {
  accessibleOwners: owners,
  accountId: 'account-1',
  categoryId: 'category-1',
  fees: [
    { amount: 6230, name: 'Admin' },
    { amount: 2500, name: 'Insurance' },
  ],
  installments: 119,
  name: 'Apartment',
  owner: owners[0].owner,
  ownerId: 'user-1',
  paymentDay: 10,
  principal: 17850000,
  rateUnit: 'YEAR' as const,
  rateValue: 10.5,
  startMonth: '2027-01',
  today: TODAY,
};

it('SHOULD preview the apartment (AC 1): rates, first and last installment, five rows', async () => {
  const preview = await setup.execute(form);

  expect(preview).toMatchObject({
    firstInstallment: 307870,
    installments: 119,
    lastMonth: '2036-11',
    monthlyAmortization: 150000,
    monthlyRate: 0.8355,
  });
  expect(preview.rows).toHaveLength(5);
  expect(preview.rows[4].month).toBe('2036-11');
  expect(preview.interestTotal).toBeGreaterThan(0);
});

it('SHOULD preview the car (AC 3) with the exact equivalent rate', async () => {
  const preview = await setup.execute({
    ...form,
    fees: [],
    installments: 25,
    principal: 4000000,
    rateUnit: 'MONTH',
    rateValue: 1.49,
  });

  expect(preview).toMatchObject({ firstInstallment: 219600, lastInstallment: expect.any(Number) });
  expect(preview.equivalentRate).toBeCloseTo(19.4205, 3);
});

it('SHOULD return every row of a short financing', async () => {
  const preview = await setup.execute({ ...form, installments: 3, principal: 300000 });

  expect(preview.rows).toHaveLength(3);
});

it('SHOULD refuse an owner the caller cannot read AND an out-of-range month', async () => {
  await expect(setup.execute({ ...form, ownerId: 'other' })).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  await expect(setup.execute({ ...form, startMonth: '2031-01' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
});

describe('fixed installment (spec 171)', () => {
  const fixedForm = {
    ...form,
    fees: [{ amount: 8730, name: 'Admin' }],
    installmentAmount: 300000,
    installments: undefined,
  };

  it('SHOULD preview the R$ 3.000,00 installment (AC 1): months, split and the SAC comparison', async () => {
    const preview = await setup.execute(fixedForm);

    expect(preview).toMatchObject({
      amortizationFirst: 142130,
      amortizationNextToLast: 288295,
      belowMinimum: false,
      firstInstallment: 300000,
      installmentAmount: 300000,
      installments: 87,
      interestTotal: 7267592,
      lastInstallment: 77102,
      lastMonth: '2034-03',
      minimumInstallment: 157871,
      sacComparison: { firstInstallment: 363042, interestTotal: 6562138 },
      termKind: 'FIXED_INSTALLMENT',
    });
    expect(preview.rows.map((row) => row.number)).toEqual([1, 2, 3, 4, 86, 87]);
    expect(preview.rows[1].amortization).toBe(143318);
  });

  it('SHOULD answer 200 with belowMinimum and no rows under the minimum (AC 2)', async () => {
    const preview = await setup.execute({ ...fixedForm, installmentAmount: 157870 });

    expect(preview).toMatchObject({
      belowMinimum: true,
      installments: 0,
      minimumInstallment: 157871,
      rows: [],
      sacComparison: null,
    });
  });

  it('SHOULD refuse a term over 600 months AND more than one term field', async () => {
    await expect(setup.execute({ ...fixedForm, installmentAmount: 157871 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    await expect(setup.execute({ ...fixedForm, installments: 119 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    await expect(setup.execute({ ...form, installments: undefined })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
  });

  it('SHOULD keep the SAC preview with its new fields empty', async () => {
    const preview = await setup.execute(form);

    expect(preview).toMatchObject({
      amortizationFirst: 150000,
      belowMinimum: false,
      installmentAmount: null,
      minimumInstallment: null,
      sacComparison: null,
      termKind: 'SAC',
    });
  });
});
