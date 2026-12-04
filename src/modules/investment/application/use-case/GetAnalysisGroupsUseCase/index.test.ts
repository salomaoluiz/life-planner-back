import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

describe('GetAnalysisGroupsUseCase', () => {
  it('SHOULD list the groups of a readable owner, hiding the archived by default', async () => {
    spies.findGroups.mockResolvedValue([groupFixture()]);

    const result = await setup.execute({ accessibleOwners: owners, ownerId: 'fam-1' });

    expect(result).toHaveLength(1);
    expect(spies.findGroups).toHaveBeenCalledWith(owners[1], false);
  });

  it('SHOULD include the archived on request AND answer 403 for an unreadable owner', async () => {
    spies.findGroups.mockResolvedValue([]);
    await setup.execute({ accessibleOwners: owners, includeArchived: true, ownerId: 'user-1' });
    expect(spies.findGroups).toHaveBeenCalledWith(owners[0], true);

    await expect(
      setup.execute({ accessibleOwners: owners, ownerId: 'someone-else' }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
