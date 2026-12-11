import { ConflictException } from '@nestjs/common';

import {
  archivedOwners,
  owners,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

const base = { accessibleOwners: owners, id: 'ptpl-1' };

describe('UpdatePackingTemplateUseCase', () => {
  beforeEach(() => {
    templateSpies.findById.mockResolvedValue(packingTemplateFixture());
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.replace.mockResolvedValue(packingTemplateFixture());
  });

  it('SHOULD rename AND replace the items in one call', async () => {
    const items = [{ category: 'Shoes', name: 'Boots', perTraveler: true }];

    await setup.execute({ ...base, items, name: ' New  name ' });

    expect(templateSpies.replace).toHaveBeenCalledWith('ptpl-1', {
      items: [expect.objectContaining({ category: 'Shoes', name: 'Boots', perTraveler: true })],
      name: 'New name',
      nameKey: 'new name',
    });
  });
  it('SHOULD keep the name check out of the way when the name is the same', async () => {
    await setup.execute({ ...base, name: 'My bag' });

    expect(templateSpies.findByNameKey).not.toHaveBeenCalled();
  });
  it('SHOULD refuse a name used by another template, an empty list AND a read only owner', async () => {
    templateSpies.findByNameKey.mockResolvedValue(packingTemplateFixture({ id: 'other' }));
    await expect(setup.execute({ ...base, name: 'Other' })).rejects.toBeInstanceOf(
      ConflictException,
    );

    await expect(setup.execute({ ...base, items: [] })).rejects.toMatchObject({
      response: { code: 'PACKING_TEMPLATE_EMPTY' },
    });
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();
  });
});
