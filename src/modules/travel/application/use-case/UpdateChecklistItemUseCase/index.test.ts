import { NotFoundException } from '@nestjs/common';

import { archivedOwners, checklistItemFixture, checklistSpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, id: 'item-1' };

describe('UpdateChecklistItemUseCase', () => {
  beforeEach(() => {
    checklistSpies.update.mockResolvedValue(checklistItemFixture({ title: 'New' }));
  });

  it('SHOULD update the title with its key AND clear optionals with null', async () => {
    await setup.execute({
      ...base,
      daysBefore: null,
      notes: null,
      title: ' New  title ',
      travelerId: 'tr-1',
    });

    expect(checklistSpies.update).toHaveBeenCalledWith('item-1', {
      daysBefore: null,
      notes: null,
      title: 'New title',
      titleKey: 'new title',
      travelerId: 'tr-1',
    });
  });
  it('SHOULD send only the fields that came', async () => {
    await setup.execute({ ...base, group: 'HOME' as never });

    expect(checklistSpies.update).toHaveBeenCalledWith('item-1', { group: 'HOME' });
  });
  it('SHOULD refuse a stranger as responsible AND an archived family', async () => {
    await expect(setup.execute({ ...base, travelerId: 'nobody' })).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TRAVELER_INVALID' },
    });
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners, title: 'x' }),
    ).rejects.toBeDefined();
  });
  it('SHOULD answer 404 for an unknown item', async () => {
    checklistSpies.findById.mockResolvedValue(null);

    await expect(setup.execute({ ...base, title: 'x' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
