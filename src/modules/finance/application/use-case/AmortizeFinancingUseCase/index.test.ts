import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { createTransaction, owners, repositories, setup, stateOf, TODAY } from './index.mocks';

const input = {
  accessibleOwners: owners,
  amount: 1000000,
  date: '2027-01-14',
  id: 'financing-1',
  today: TODAY,
  userId: 'user-1',
};

beforeEach(() => {
  repositories.state.load.mockResolvedValue([stateOf()]);
});

it('SHOULD create a paid linked expense row AND an EXTRA_PAYMENT event (AC 9)', async () => {
  const result = await setup.execute({ ...input, mode: 'REDUCE_TERM' });

  expect(createTransaction.execute).toHaveBeenCalledWith(
    expect.objectContaining({
      accountId: 'account-1',
      categoryId: 'category-1',
      description: 'Car · amortização',
      financingId: 'financing-1',
      paid: true,
      type: 'EXPENSE',
      value: 1000000,
    }),
  );
  expect(repositories.financing.createFinancingEvent).toHaveBeenCalledWith({
    createdBy: 'user-1',
    date: '2027-01-14',
    financingId: 'financing-1',
    kind: 'EXTRA_PAYMENT',
    mode: 'REDUCE_TERM',
    transactionId: 'transaction-9',
  });
  expect(result.transactionId).toBe('transaction-9');
  expect(repositories.state.sync).toHaveBeenCalled();
});

it('SHOULD use the financing default mode AND another paying account when given', async () => {
  await setup.execute({ ...input, accountId: 'account-2', locale: 'en-US' });

  expect(createTransaction.execute).toHaveBeenCalledWith(
    expect.objectContaining({ accountId: 'account-2', description: 'Car · amortization' }),
  );
  expect(repositories.financing.createFinancingEvent).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'REDUCE_INSTALLMENT' }),
  );
});

it('SHOULD refuse a future date AND a paid off financing, writing nothing', async () => {
  await expect(setup.execute({ ...input, date: '2027-02-01' })).rejects.toMatchObject({
    response: { code: 'FINANCING_DATE_IN_FUTURE' },
  });

  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ installments: 1 }), [buildPayment({ amount: 4059600 })]),
  ]);
  await expect(setup.execute(input)).rejects.toMatchObject({
    response: { code: 'FINANCING_PAID_OFF' },
  });
  expect(createTransaction.execute).not.toHaveBeenCalled();
});
