import { InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const access = { owner: OwnerType.FAMILY, ownerId: 'fam' };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('AllocationRepository', () => {
  it('SHOULD map targets from rows AND to rows', async () => {
    spies.findTargets.mockResolvedValue([
      { asset_class: 'BR_REIT', max_asset_in_class_bp: 2500, target_bp: 3000 },
    ]);
    const repository = await setup();

    expect(await repository.findTargets(access)).toEqual([
      { assetClass: InvestmentAssetClass.BR_REIT, maxAssetInClassBp: 2500, targetBp: 3000 },
    ]);
    await repository.replaceTargets(access, [
      { assetClass: InvestmentAssetClass.BR_STOCK, targetBp: 10_000 },
      { assetClass: InvestmentAssetClass.BR_REIT, maxAssetInClassBp: 2000, targetBp: 5000 },
    ]);

    expect(spies.replaceTargets).toHaveBeenCalledWith('FAMILY', 'fam', [
      { asset_class: 'BR_STOCK', max_asset_in_class_bp: null, target_bp: 10_000 },
      { asset_class: 'BR_REIT', max_asset_in_class_bp: 2000, target_bp: 5000 },
    ]);
  });

  it('SHOULD map the settings (bigint to number) OR undefined', async () => {
    spies.findSettings.mockResolvedValueOnce(null);
    spies.findSettings.mockResolvedValueOnce({
      max_asset_portfolio_bp: 1000,
      max_assets: 3,
      min_block_cents: BigInt(70_000),
    });
    spies.upsertSettings.mockResolvedValue({
      max_asset_portfolio_bp: null,
      max_assets: 1,
      min_block_cents: BigInt(0),
    });
    const repository = await setup();

    expect(await repository.findSettings(access)).toBeUndefined();
    expect(await repository.findSettings(access)).toEqual({
      maxAssetPortfolioBp: 1000,
      maxAssets: 3,
      minBlockCents: 70_000,
    });
    expect(await repository.upsertSettings(access, { maxAssets: 1, minBlockCents: 0 })).toEqual({
      maxAssetPortfolioBp: null,
      maxAssets: 1,
      minBlockCents: 0,
    });
    expect(spies.upsertSettings).toHaveBeenCalledWith('FAMILY', 'fam', {
      max_asset_portfolio_bp: undefined,
      max_assets: 1,
      min_block_cents: 0,
    });
  });

  it('SHOULD delete by owner', async () => {
    await (await setup()).deleteByOwner(access);

    expect(spies.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'fam');
  });
});
