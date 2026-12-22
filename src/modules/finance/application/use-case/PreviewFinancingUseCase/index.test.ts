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
