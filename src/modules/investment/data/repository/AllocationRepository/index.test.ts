import { InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const access = { owner: OwnerType.FAMILY, ownerId: 'fam' };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('AllocationRepository', () => {
  it('SHOULD map targets from rows AND to rows', async () => {
    spies.findTargets.mockResolvedValue([{ asset_class: 'BR_REIT', target_bp: 3000 }]);
    const repository = await setup();

    expect(await repository.findTargets(access)).toEqual([
      { assetClass: InvestmentAssetClass.BR_REIT, targetBp: 3000 },
    ]);
    await repository.replaceTargets(access, [
      { assetClass: InvestmentAssetClass.BR_STOCK, targetBp: 10_000 },
    ]);

    expect(spies.replaceTargets).toHaveBeenCalledWith('FAMILY', 'fam', [
      { asset_class: 'BR_STOCK', target_bp: 10_000 },
    ]);
  });

  it('SHOULD map the settings (bigint to number) OR undefined', async () => {
    spies.findSettings.mockResolvedValueOnce(null);
    spies.findSettings.mockResolvedValueOnce({ max_assets: 3, min_block_cents: BigInt(70_000) });
    spies.upsertSettings.mockResolvedValue({ max_assets: 1, min_block_cents: BigInt(0) });
    const repository = await setup();

    expect(await repository.findSettings(access)).toBeUndefined();
    expect(await repository.findSettings(access)).toEqual({ maxAssets: 3, minBlockCents: 70_000 });
    expect(await repository.upsertSettings(access, { maxAssets: 1, minBlockCents: 0 })).toEqual({
      maxAssets: 1,
      minBlockCents: 0,
    });
    expect(spies.upsertSettings).toHaveBeenCalledWith('FAMILY', 'fam', {
      max_assets: 1,
      min_block_cents: 0,
    });
  });

  it('SHOULD delete by owner', async () => {
    await (await setup()).deleteByOwner(access);

    expect(spies.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'fam');
  });
});
