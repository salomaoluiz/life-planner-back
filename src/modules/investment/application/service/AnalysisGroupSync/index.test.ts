import { Test } from '@nestjs/testing';

import { analysisRepositorySpies } from '@investment/domain/entity/mocks/analysis.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { AnalysisGroupSync } from './index';

const spies = analysisRepositorySpies();
const asset = {
  assetClass: InvestmentAssetClass.BR_REIT,
  id: 'a-1',
  owner: OwnerType.USER,
  ownerId: 'u-1',
};

async function setup(): Promise<AnalysisGroupSync> {
  const module = await Test.createTestingModule({
    providers: [AnalysisGroupSync, { provide: 'IAnalysisRepository', useValue: spies }],
  }).compile();

  return module.get(AnalysisGroupSync);
}

describe('AnalysisGroupSync', () => {
  it('SHOULD link the class defaults of a new asset without dropping anything', async () => {
    await (await setup()).onCreated(asset);

    expect(spies.syncAssetDefaults).toHaveBeenCalledWith(asset, false);
  });

  it('SHOULD drop the groups that no longer fit after a class or owner change', async () => {
    await (await setup()).onChanged(asset);

    expect(spies.syncAssetDefaults).toHaveBeenCalledWith(asset, true);
  });
});
