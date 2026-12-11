import { ConflictException } from '@nestjs/common';

import { TripChecklistGroup } from '@travel/domain/enum';

import {
  archivedOwners,
  checklistTemplateFixture,
  owners,
  setup,
  templateSpies,
} from './index.mocks';

const base = { accessibleOwners: owners, id: 'tpl-1' };

describe('UpdateChecklistTemplateUseCase', () => {
  beforeEach(() => {
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.replace.mockResolvedValue(checklistTemplateFixture());
  });

  it('SHOULD rename AND replace the whole item list', async () => {
    const items = [
      { daysBefore: null, group: TripChecklistGroup.HOME, perTraveler: true, title: 'Pets' },
    ];

    await setup.execute({ ...base, items, name: ' New  name ' });

    expect(templateSpies.replace).toHaveBeenCalledWith('tpl-1', {
      items: [{ daysBefore: null, group: 'HOME', notes: null, perTraveler: true, title: 'Pets' }],
      name: 'New name',
      nameKey: 'new name',
    });
  });
  it('SHOULD keep the name when only the items come', async () => {
    await setup.execute({ ...base, items: [{ title: 'x' }] });

    expect(templateSpies.replace.mock.calls[0][1]).not.toHaveProperty('name');
  });
  it('SHOULD refuse a name used by another template (409) but accept the same name', async () => {
    templateSpies.findByNameKey.mockResolvedValue(checklistTemplateFixture({ id: 'other' }));
    await expect(setup.execute({ ...base, name: 'Another' })).rejects.toBeInstanceOf(
      ConflictException,
    );

    await expect(setup.execute({ ...base, name: 'Europe with kids' })).resolves.toBeDefined();
  });
  it('SHOULD refuse an empty list AND an archived owner', async () => {
    await expect(setup.execute({ ...base, items: [] })).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATE_EMPTY' },
    });
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners, name: 'x' }),
    ).rejects.toBeDefined();
  });
});
