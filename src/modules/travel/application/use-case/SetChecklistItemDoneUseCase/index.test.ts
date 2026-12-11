import { NotFoundException } from '@nestjs/common';

import { archivedOwners, checklistItemFixture, checklistSpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'item-1', userId: 'user-9' };

describe('SetChecklistItemDoneUseCase', () => {
  it('SHOULD tick the item for the requesting user', async () => {
    checklistSpies.setDone.mockResolvedValue(
      checklistItemFixture({ doneAt: new Date(), doneBy: 'user-9' }),
    );

    await expect(setup.execute(base)).resolves.toMatchObject({ item: { doneBy: 'user-9' } });
    expect(checklistSpies.setDone).toHaveBeenCalledWith('item-1', 'user-9');
  });
  it('SHOULD refuse a read only owner AND answer 404 for an unknown item', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    checklistSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
