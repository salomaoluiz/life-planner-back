import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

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
