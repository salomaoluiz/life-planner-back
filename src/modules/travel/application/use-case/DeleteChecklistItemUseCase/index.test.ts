import { NotFoundException } from '@nestjs/common';

import { checklistSpies, owners, setup, tripFixture, tripSpies } from './index.mocks';

const base = { accessibleOwners: owners, id: 'item-1', userId: 'user-1' };

describe('DeleteChecklistItemUseCase', () => {
  it('SHOULD delete the item', async () => {
    await setup.execute(base);

    expect(checklistSpies.deleteById).toHaveBeenCalledWith('item-1');
  });
  it('SHOULD answer 404 for an unknown item AND for the item of an unreadable trip', async () => {
    checklistSpies.findById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);

    checklistSpies.findById.mockResolvedValue({ id: 'item-1', tripId: 'trip-1' });
    tripSpies.findById.mockResolvedValue(tripFixture({ ownerId: 'other' }));
    await expect(setup.execute(base)).rejects.toBeInstanceOf(NotFoundException);
    expect(checklistSpies.deleteById).not.toHaveBeenCalled();
  });
});
