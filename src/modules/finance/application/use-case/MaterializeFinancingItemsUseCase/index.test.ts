import { buildFinancing } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { envMock, owners, repositories, setup, stateOf, TODAY } from './index.mocks';

beforeEach(() => {
  envMock.financeMaterializationGateTtlMs = 60000;
});

it('SHOULD create the missing item of every active financing for the job (no owners) (AC 4)', async () => {
  repositories.state.syncState.mockResolvedValue({ id: 'item' });

  await expect(setup.execute({ today: TODAY })).resolves.toBe(1);
  expect(repositories.financing.findActiveFinancings).toHaveBeenCalled();
  expect(repositories.state.syncState).toHaveBeenCalledTimes(1);
});

it('SHOULD skip financings that already have an item AND archived ones', async () => {
  repositories.financing.findActiveFinancings.mockResolvedValue([
    buildFinancing(),
    buildFinancing({ archivedAt: new Date(), id: 'archived' }),
  ]);
  repositories.state.load.mockResolvedValue([{ ...stateOf(), item: { id: 'item-1' } }]);

  await expect(setup.execute({ today: TODAY })).resolves.toBe(0);
  expect(repositories.state.syncState).not.toHaveBeenCalled();
  expect(repositories.state.load).toHaveBeenCalledWith(
    [expect.objectContaining({ id: 'financing-1' })],
    TODAY,
  );
});

it('SHOULD remember a read for the owners inside the TTL, so a second read does nothing', async () => {
  await setup.execute({ owners, today: TODAY });
  await setup.execute({ owners, today: TODAY });

  expect(repositories.financing.findFinancingsByOwners).toHaveBeenCalledTimes(1);
});

it('SHOULD run every time when the TTL is 0', async () => {
  envMock.financeMaterializationGateTtlMs = 0;

  await setup.execute({ owners, today: TODAY });
  await setup.execute({ owners, today: TODAY });

  expect(repositories.financing.findFinancingsByOwners).toHaveBeenCalledTimes(2);
});
