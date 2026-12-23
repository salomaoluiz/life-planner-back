import {
  buildFinancing,
  buildFixedFinancing,
  buildPayment,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

const input = {
  accessibleOwners: owners,
  id: 'financing-1',
  installments: 110,
  today: TODAY,
  userId: 'user-1',
};

it('SHOULD store a TERM_CHANGE dated today AND sync the item (AC 12)', async () => {
  repositories.state.load.mockResolvedValue([stateOf()]);

  await setup.execute(input);

  expect(repositories.financing.createFinancingEvent).toHaveBeenCalledWith({
    createdBy: 'user-1',
    date: TODAY,
    financingId: 'financing-1',
    installments: 110,
    kind: 'TERM_CHANGE',
  });
  expect(repositories.state.sync).toHaveBeenCalled();
});

it('SHOULD refuse a term above 600 AND a paid off financing', async () => {
  repositories.state.load.mockResolvedValue([stateOf()]);
  await expect(setup.execute({ ...input, installments: 601 })).rejects.toThrow();

  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ installments: 1 }), [buildPayment({ amount: 4059600 })]),
  ]);
  await expect(setup.execute(input)).rejects.toMatchObject({
    response: { code: 'FINANCING_PAID_OFF' },
  });
});

describe('fixed installment (spec 171)', () => {
  const fixed = { accessibleOwners: owners, id: 'financing-1', today: TODAY, userId: 'user-1' };

  beforeEach(() => {
    repositories.financing.findFinancingById.mockResolvedValue(buildFixedFinancing());
    repositories.state.load.mockResolvedValue([stateOf(buildFixedFinancing())]);
  });

  it('SHOULD store a PAYMENT_CHANGE with the new amount (AC 8)', async () => {
    await setup.execute({ ...fixed, installmentAmount: 350000 });

    expect(repositories.financing.createFinancingEvent).toHaveBeenCalledWith({
      createdBy: 'user-1',
      date: TODAY,
      financingId: 'financing-1',
      installmentAmount: 350000,
      kind: 'PAYMENT_CHANGE',
    });
    expect(repositories.state.sync).toHaveBeenCalled();
  });

  it('SHOULD refuse an amount below the minimum of the open month, accept the minimum limit', async () => {
    await expect(setup.execute({ ...fixed, installmentAmount: 157870 })).rejects.toMatchObject({
      response: { code: 'FINANCING_INSTALLMENT_TOO_LOW', minimum: 157871 },
    });
    // 157871 is not too low, but it needs more than 600 months.
    await expect(setup.execute({ ...fixed, installmentAmount: 157871 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    expect(repositories.financing.createFinancingEvent).not.toHaveBeenCalled();
  });

  it('SHOULD go back to SAC with the installments or the monthly amortization (AC 9)', async () => {
    await setup.execute({ ...fixed, installments: 60 });
    expect(repositories.financing.createFinancingEvent).toHaveBeenLastCalledWith({
      createdBy: 'user-1',
      date: TODAY,
      financingId: 'financing-1',
      installments: 60,
      kind: 'TERM_CHANGE',
    });

    // 17.850.000 / 297.500 = 60
    await setup.execute({ ...fixed, monthlyAmortization: 297500 });
    expect(repositories.financing.createFinancingEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ installments: 60, kind: 'TERM_CHANGE' }),
    );
    await expect(setup.execute({ ...fixed, monthlyAmortization: 10000 })).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
  });

  it('SHOULD refuse none or more than one term field', async () => {
    await expect(setup.execute(fixed)).rejects.toMatchObject({
      response: { code: 'FINANCING_TERM_INVALID' },
    });
    await expect(
      setup.execute({ ...fixed, installmentAmount: 350000, installments: 60 }),
    ).rejects.toMatchObject({ response: { code: 'FINANCING_TERM_INVALID' } });
  });
});
