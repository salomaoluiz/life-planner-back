import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { archivedOwners, owners, setup, templateSpies } from './index.mocks';

const summary = {
  categoryCount: 2,
  id: 'ptpl-1',
  itemCount: 5,
  name: 'My bag',
  nameKey: 'my bag',
  owner: OwnerType.USER,
  ownerId: 'user-1',
};

describe('ListPackingTemplatesUseCase', () => {
  it('SHOULD list the templates of every readable owner AND the BASIC preset in the locale', async () => {
    templateSpies.listSummaries.mockResolvedValue([summary]);

    const result = await setup.execute({ accessibleOwners: owners, locale: 'pt-BR' });

    expect(result.items).toEqual([{ ...summary, canWrite: true }]);
    expect(result.presets).toHaveLength(1);
    expect(result.presets[0]).toMatchObject({ key: 'BASIC', name: 'Mala básica' });
    expect(templateSpies.listSummaries).toHaveBeenCalledWith([
      { owner: 'USER', ownerId: 'user-1' },
    ]);
  });
  it('SHOULD mark the templates of an archived family as read only', async () => {
    templateSpies.listSummaries.mockResolvedValue([summary]);

    const result = await setup.execute({ accessibleOwners: archivedOwners });

    expect(result.items[0].canWrite).toBe(false);
  });
});
