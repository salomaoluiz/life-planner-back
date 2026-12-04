import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { investmentSpies, setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const asset = assetFixture({ id: 'asset-1', ownerId: 'user-1' });
const stock = groupFixture({ id: 'stock' });
const reit = groupFixture({
  classes: [{ assetClass: InvestmentAssetClass.BR_REIT, isDefault: false }],
  id: 'reit',
});

beforeEach(() => {
  investmentSpies.findAssetById.mockResolvedValue(asset);
  spies.findGroups.mockResolvedValue([stock, reit]);
  spies.findAssetGroups.mockResolvedValue([stock]);
});

describe('SetAssetAnalysisGroupsUseCase', () => {
  it('SHOULD replace the links with the allowed groups (once each) AND return them', async () => {
    const result = await setup.execute({
      accessibleOwners: owners,
      groupIds: ['stock', 'stock'],
      id: 'asset-1',
    });

    expect(spies.replaceAssetGroups).toHaveBeenCalledWith('asset-1', ['stock']);
    expect(result).toEqual([stock]);
  });

  it('SHOULD answer 422 MATRIX_GROUP_NOT_ALLOWED for another class, an archived or an unknown group', async () => {
    for (const groupId of ['reit', 'gone']) {
      await expect(
        setup.execute({ accessibleOwners: owners, groupIds: [groupId], id: 'asset-1' }),
      ).rejects.toMatchObject({ response: { code: 'MATRIX_GROUP_NOT_ALLOWED' }, status: 422 });
    }
    expect(spies.replaceAssetGroups).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for an unreadable asset AND 422 for an archived family', async () => {
    investmentSpies.findAssetById.mockResolvedValueOnce(undefined);
    await expect(
      setup.execute({ accessibleOwners: owners, groupIds: [], id: 'asset-1' }),
    ).rejects.toMatchObject({ status: 404 });

    investmentSpies.findAssetById.mockResolvedValueOnce(
      assetFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-archived' }),
    );
    await expect(
      setup.execute({ accessibleOwners: owners, groupIds: [], id: 'asset-1' }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
