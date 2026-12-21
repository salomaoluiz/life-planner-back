import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

const input = {
  accessibleOwners: owners,
  balance: 3850000,
  date: '2027-01-10',
  id: 'financing-1',
  today: TODAY,
  userId: 'user-1',
};

beforeEach(() => {
  repositories.state.load.mockResolvedValue([stateOf()]);
});

it('SHOULD store the adjustment as an event AND sync the item (AC 11)', async () => {
  await setup.execute(input);

  expect(repositories.financing.createFinancingEvent).toHaveBeenCalledWith({
    balance: 3850000,
    createdBy: 'user-1',
    date: '2027-01-10',
    financingId: 'financing-1',
    kind: 'BALANCE_ADJUSTMENT',
  });
  expect(repositories.state.sync).toHaveBeenCalled();
});

it('SHOULD refuse a future date AND a paid off financing', async () => {
  await expect(setup.execute({ ...input, date: '2027-02-01' })).rejects.toMatchObject({
    response: { code: 'FINANCING_DATE_IN_FUTURE' },
  });

  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ installments: 1 }), [buildPayment({ amount: 4059600 })]),
  ]);
  await expect(setup.execute(input)).rejects.toMatchObject({
    response: { code: 'FINANCING_PAID_OFF' },
  });
  expect(repositories.financing.createFinancingEvent).not.toHaveBeenCalled();
});
