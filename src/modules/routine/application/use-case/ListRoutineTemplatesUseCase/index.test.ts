import { routineTemplateFixture } from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

describe('ListRoutineTemplatesUseCase', () => {
  it('SHOULD return the presets even with no owner access and read no template', async () => {
    const result = await setup.execute({ accessibleOwners: [] });

    expect(result.presets).toHaveLength(12);
    expect(result.groups).toHaveLength(5);
    expect(result.items).toEqual([]);
    expect(templateSpies.listByOwners).toHaveBeenCalledWith([]);
  });

  it('SHOULD localize the presets and fall back to en-US', async () => {
    expect((await setup.execute({ accessibleOwners: [], locale: 'pt-BR' })).groups[0].name).toBe(
      'Casa',
    );
    expect((await setup.execute({ accessibleOwners: [], locale: 'xx' })).groups[0].name).toBe(
      'House',
    );
  });

  it('SHOULD list the templates of the owners with the counts and mark an archived family read only', async () => {
    templateSpies.listByOwners.mockResolvedValue([
      {
        data: { taskCount: 3, taskPreview: ['A', 'B', 'C'] },
        template: routineTemplateFixture({ id: 'a' }),
      },
      {
        data: { taskCount: 1, taskPreview: ['Z'] },
        template: routineTemplateFixture({ id: 'b', owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
      },
    ]);

    const result = await setup.execute({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: 'user-1' },
        { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
      ],
    });

    expect(templateSpies.listByOwners).toHaveBeenCalledWith([
      { owner: 'USER', ownerId: 'user-1' },
      { owner: 'FAMILY', ownerId: 'fam-old' },
    ]);
    expect(result.items.map((item) => [item.id, item.taskCount, item.canWrite])).toEqual([
      ['a', 3, true],
      ['b', 1, false],
    ]);
  });
});
