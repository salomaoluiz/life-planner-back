import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, stockSpies } from './index.mocks';

describe('RemoveStockLinksUseCase', () => {
  it('SHOULD remove the links of other owners and name the tasks (AC 173)', async () => {
    stockSpies.deleteLinksByItemAndOwnerMismatch.mockResolvedValue([
      { taskId: 't1', taskName: 'Feed the dog' },
    ]);

    await expect(
      setup.execute({ itemId: 'i1', owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    ).resolves.toEqual({ removed: [{ taskId: 't1', taskName: 'Feed the dog' }] });
    expect(stockSpies.deleteLinksByItemAndOwnerMismatch).toHaveBeenCalledWith(
      'i1',
      'FAMILY',
      'fam-1',
    );
  });

  it('SHOULD answer an empty list when every link already belongs to the owner', async () => {
    await expect(
      setup.execute({ itemId: 'i1', owner: OwnerType.USER, ownerId: 'u1' }),
    ).resolves.toEqual({ removed: [] });
  });
});
