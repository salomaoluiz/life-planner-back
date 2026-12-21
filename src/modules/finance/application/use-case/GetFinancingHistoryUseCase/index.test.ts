import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

it('SHOULD return the page after the cursor', async () => {
  const payments = Array.from({ length: 31 }, (_, index) =>
    buildPayment({
      date: `2027-01-${String(index + 1).padStart(2, '0')}`,
      month: '2027-01',
      transactionId: `t${String(index).padStart(2, '0')}`,
    }),
  );
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), payments)]);

  const page = await setup.execute({
    accessibleOwners: owners,
    cursor: '30',
    id: 'financing-1',
    today: TODAY,
  });

  expect(page.items).toHaveLength(1);
  expect(page.nextCursor).toBeNull();
});

it('SHOULD start at the beginning without a cursor', async () => {
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), [buildPayment()])]);

  const page = await setup.execute({ accessibleOwners: owners, id: 'financing-1', today: TODAY });

  expect(page.items).toHaveLength(1);
});
