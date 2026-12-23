import {
  buildFinancing,
  buildFixedFinancing,
  buildPayment,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

const input = { accessibleOwners: owners, amount: 380000, id: 'financing-1', today: TODAY };

it('SHOULD show the effect of an extra amortization (AC 6 numbers, reduce term)', async () => {
  repositories.state.load.mockResolvedValue([stateOf()]);

  const simulation = await setup.execute({ ...input, amount: 160400, mode: 'REDUCE_TERM' });

  expect(simulation).toMatchObject({ balance: 3679600, installments: 23, lastMonth: '2028-12' });
  expect(simulation.interestSaved).toBeGreaterThan(0);
  expect(simulation.nextInstallment).toBe(160000 + Math.round(3679600 * 0.0149));
});

it('SHOULD default to the mode of the financing and keep the term when reducing the installment', async () => {
  repositories.state.load.mockResolvedValue([stateOf()]);

  const simulation = await setup.execute({ ...input, amount: 160400 });

  expect(simulation.installments).toBe(24);
  expect(simulation.lastMonth).toBe('2029-01');
});

it('SHOULD simulate on top of an installment already recorded this month', async () => {
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), [buildPayment()])]);

  const simulation = await setup.execute({ ...input, amount: 100000 });

  expect(simulation.balance).toBe(3840000 - 100000);
});

it('SHOULD refuse a paid off financing', async () => {
  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ installments: 1 }), [buildPayment({ amount: 4059600 })]),
  ]);

  await expect(setup.execute(input)).rejects.toMatchObject({
    response: { code: 'FINANCING_PAID_OFF' },
  });
});

describe('fixed installment (spec 171)', () => {
  const installment = buildPayment({ amount: 300000, month: '2027-01' });

  beforeEach(() => {
    repositories.financing.findFinancingById.mockResolvedValue(buildFixedFinancing());
    repositories.state.load.mockResolvedValue([stateOf(buildFixedFinancing(), [installment])]);
  });

  it('SHOULD keep the amount and shorten the term when reducing the term (AC 6)', async () => {
    const simulation = await setup.execute({ ...input, amount: 1000000, mode: 'REDUCE_TERM' });

    expect(simulation).toMatchObject({
      balance: 16707870,
      installmentAmount: 300000,
      installments: 79,
      interestSaved: 983449,
      lastMonth: '2033-08',
      nextAmortization: 151673,
      nextInstallment: 300000,
    });
  });

  it('SHOULD return the new amount and keep the end month when reducing the installment (AC 7)', async () => {
    const simulation = await setup.execute({
      ...input,
      amount: 1000000,
      mode: 'REDUCE_INSTALLMENT',
    });

    expect(simulation).toMatchObject({
      installmentAmount: 281871,
      lastMonth: '2034-03',
      nextInstallment: 281871,
    });
  });

  it('SHOULD answer a null amount for a SAC financing', async () => {
    repositories.financing.findFinancingById.mockResolvedValue(buildFinancing());
    repositories.state.load.mockResolvedValue([stateOf()]);

    expect((await setup.execute(input)).installmentAmount).toBeNull();
  });
});

it('SHOULD answer zeros after the last installment', async () => {
  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ installments: 1 }), [], [], '2027-01'),
  ]);

  const simulation = await setup.execute({ ...input, amount: 3840000 });

  expect(simulation).toMatchObject({ installments: 0, nextAmortization: 0, nextInstallment: 0 });
});
