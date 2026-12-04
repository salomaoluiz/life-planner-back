import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];

beforeEach(() => {
  spies.findGroups.mockResolvedValue([groupFixture({ id: 'a' }), groupFixture({ id: 'b' })]);
});

describe('ReorderAnalysisGroupsUseCase', () => {
  it('SHOULD save the order WHEN the list holds every active group once', async () => {
    await setup.execute({ accessibleOwners: owners, ids: ['b', 'a'], ownerId: 'user-1' });

    expect(spies.setOrder).toHaveBeenCalledWith(owners[0], ['b', 'a']);
  });

  it('SHOULD answer 422 WHEN the set differs, repeats or is incomplete', async () => {
    for (const ids of [['a'], ['a', 'a'], ['a', 'x']]) {
      await expect(
        setup.execute({ accessibleOwners: owners, ids, ownerId: 'user-1' }),
      ).rejects.toMatchObject({ response: { code: 'MATRIX_ORDER_MISMATCH' }, status: 422 });
    }
    expect(spies.setOrder).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 AND 422 for an unreadable or archived owner', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, ids: [], ownerId: 'nobody' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup.execute({ accessibleOwners: owners, ids: [], ownerId: 'fam-archived' }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
