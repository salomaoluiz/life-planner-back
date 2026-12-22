import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

it('SHOULD return the state with the first page of the history', async () => {
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), [buildPayment()])]);

  const detail = await setup.execute({ accessibleOwners: owners, id: 'financing-1', today: TODAY });

  expect(detail.state.financing.id).toBe('financing-1');
  expect(detail.history.items).toHaveLength(1);
  expect(detail.history.nextCursor).toBeNull();
});

it('SHOULD page the history by 30 with a cursor', async () => {
  const payments = Array.from({ length: 31 }, (_, index) =>
    buildPayment({
      date: `2027-01-${String(index + 1).padStart(2, '0')}`,
      eventId: null,
      month: null,
      transactionId: `t${index}`,
    }),
  );
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), payments)]);
  const detail = await setup.execute({ accessibleOwners: owners, id: 'financing-1', today: TODAY });

  expect(detail.history.items).toHaveLength(0);

  const withMonths = Array.from({ length: 31 }, (_, index) =>
    buildPayment({
      date: `2027-01-${String(index + 1).padStart(2, '0')}`,
      month: '2027-01',
      transactionId: `t${index}`,
    }),
  );
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), withMonths)]);
  const first = await setup.execute({ accessibleOwners: owners, id: 'financing-1', today: TODAY });

  expect(first.history.items).toHaveLength(30);
  expect(first.history.nextCursor).toBe('30');
});
