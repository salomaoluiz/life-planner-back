import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './allocation.controller.mocks';

it('SHOULD read the allocation of one owner', async () => {
  expect(await setup.get(mocks.request, { ownerId: mocks.ownerId })).toBe(mocks.result);
  expect(mocks.service.get).toHaveBeenCalledWith(mocks.userId, { ownerId: mocks.ownerId });
});

it('SHOULD refuse a read without a valid owner', async () => {
  await expect(setup.get(mocks.request, {})).rejects.toThrow(ValidationError);
  await expect(setup.get(mocks.request, { ownerId: 'all' })).rejects.toThrow(ValidationError);
});

it('SHOULD save targets, settings AND simulate with the validated body', async () => {
  const targets = [{ assetClass: 'BR_STOCK', maxAssetInClassBp: 2000, targetBp: 10_000 }];

  await setup.setTargets(mocks.request, { ownerId: mocks.ownerId, targets });
  await setup.setSettings(mocks.request, {
    maxAssetPortfolioBp: 1000,
    maxAssets: 2,
    minBlockCents: 50_000,
    ownerId: mocks.ownerId,
  });
  await setup.simulate(mocks.request, { amountCents: 1_000_000, ownerId: mocks.ownerId });

  expect(mocks.service.setTargets).toHaveBeenCalledWith(mocks.userId, {
    ownerId: mocks.ownerId,
    targets,
  });
  expect(mocks.service.setSettings).toHaveBeenCalledWith(mocks.userId, {
    maxAssetPortfolioBp: 1000,
    maxAssets: 2,
    minBlockCents: 50_000,
    ownerId: mocks.ownerId,
  });
  expect(mocks.service.simulate).toHaveBeenCalledWith(mocks.userId, {
    amountCents: 1_000_000,
    ownerId: mocks.ownerId,
  });
});

it('SHOULD refuse unknown fields AND classes in the bodies', async () => {
  await expect(
    setup.setTargets(mocks.request, {
      ownerId: mocks.ownerId,
      targets: [{ assetClass: 'GOLD', targetBp: 10_000 }],
    }),
  ).rejects.toThrow(ValidationError);
  await expect(
    setup.simulate(mocks.request, { amountCents: 1, extra: true, ownerId: mocks.ownerId }),
  ).rejects.toThrow(ValidationError);
  expect(mocks.service.setTargets).not.toHaveBeenCalled();
});
