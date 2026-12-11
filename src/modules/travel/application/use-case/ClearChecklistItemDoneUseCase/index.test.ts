import { NotFoundException } from '@nestjs/common';

import { archivedOwners, checklistItemFixture, checklistSpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'item-1', userId: 'user-9' };

describe('ClearChecklistItemDoneUseCase', () => {
  it('SHOULD untick the item', async () => {
    checklistSpies.setDone.mockResolvedValue(checklistItemFixture());

    await setup.execute(base);

    expect(checklistSpies.setDone).toHaveBeenCalledWith('item-1', null);
  });
  it('SHOULD refuse a read only owner AND answer 404 for an unknown item', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    checklistSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
