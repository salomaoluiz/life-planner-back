import { NotFoundException } from '@nestjs/common';

import { scenario, setup, spies } from './index.mocks';

it('SHOULD list the series of an asset with their next payment date', async () => {
  const views = await setup.execute({
    accessibleOwners: scenario.owners,
    assetId: scenario.asset.id,
  });

  expect(views).toEqual([
    { nextPaymentDate: '2026-12-15', plannedCount: 1, series: scenario.series },
  ]);
  expect(spies.series.findByAsset).toHaveBeenCalledWith(scenario.asset.id);
  expect(spies.series.countPlannedBySeries).toHaveBeenCalledWith([scenario.series.id]);
});

it('SHOULD count 0 pending incomes for a series the grouped read does not return', async () => {
  spies.series.countPlannedBySeries.mockResolvedValue({});

  const views = await setup.execute({
    accessibleOwners: scenario.owners,
    assetId: scenario.asset.id,
  });

  expect(views[0].plannedCount).toBe(0);
});

it('SHOULD answer 404 for an asset out of reach', async () => {
  await expect(
    setup.execute({ accessibleOwners: [], assetId: scenario.asset.id }),
  ).rejects.toBeInstanceOf(NotFoundException);
});
