import { buildFinancing, buildPayment } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, stateOf, TODAY } from './index.mocks';

function paidOff() {
  return stateOf(buildFinancing({ id: 'paid', installments: 1 }), [
    buildPayment({ amount: 4059600, financingId: 'paid' }),
  ]);
}

beforeEach(() => {
  repositories.financing.findFinancingsByOwners.mockResolvedValue([
    buildFinancing(),
    buildFinancing({ id: 'paid' }),
  ]);
  repositories.state.load.mockResolvedValue([stateOf(), paidOff()]);
});

it('SHOULD list the active financings with the tiles', async () => {
  const result = await setup.execute({ accessibleOwners: owners, status: 'ACTIVE', today: TODAY });

  expect(result.states).toHaveLength(1);
  expect(result.totals).toEqual({
    balance: 4000000,
    // The paid off financing's interest of the year counts too.
    interestPaidYear: 59600,
    nextInstallments: 219600,
  });
});

it('SHOULD list paid off and archived financings under PAID_OFF', async () => {
  const result = await setup.execute({
    accessibleOwners: owners,
    status: 'PAID_OFF',
    today: TODAY,
  });

  expect(result.states.map((state) => state.financing.id)).toEqual(['paid']);

  repositories.state.load.mockResolvedValue([stateOf(buildFinancing({ archivedAt: new Date() }))]);
  const archived = await setup.execute({
    accessibleOwners: owners,
    status: 'PAID_OFF',
    today: TODAY,
  });

  expect(archived.states).toHaveLength(1);
});

it('SHOULD sum the interest paid in the current year', async () => {
  repositories.state.load.mockResolvedValue([stateOf(buildFinancing(), [buildPayment()])]);
  const result = await setup.execute({ accessibleOwners: owners, today: TODAY });

  expect(result.totals.interestPaidYear).toBe(59600);
  expect(result.totals.nextInstallments).toBe(0);
});

it('SHOULD answer empty without readable owners', async () => {
  const result = await setup.execute({
    accessibleOwners: owners,
    ownerIds: ['nobody'],
    today: TODAY,
  });

  expect(result.states).toEqual([]);
  expect(repositories.financing.findFinancingsByOwners).not.toHaveBeenCalled();
});

it('SHOULD create the missing item of the month while listing AND show it on the state', async () => {
  repositories.state.syncState.mockResolvedValue({ id: 'item-9', status: 'OPEN' });
  repositories.state.load.mockResolvedValue([stateOf()]);

  const result = await setup.execute({ accessibleOwners: owners, today: TODAY });

  expect(repositories.state.syncState).toHaveBeenCalledTimes(1);
  expect(result.states[0].item).toEqual({ id: 'item-9', status: 'OPEN' });
});

it('SHOULD not write for an archived financing or one that already has its item', async () => {
  repositories.state.load.mockResolvedValue([
    stateOf(buildFinancing({ archivedAt: new Date() })),
    { ...stateOf(), item: { id: 'item-1' } },
  ]);

  await setup.execute({ accessibleOwners: owners, status: 'PAID_OFF', today: TODAY });

  expect(repositories.state.syncState).not.toHaveBeenCalled();
});
