import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { archivedOwners, setup, templateSpies } from './index.mocks';

describe('ListChecklistTemplatesUseCase', () => {
  it('SHOULD list the presets in the language AND the templates with canWrite', async () => {
    templateSpies.listSummaries.mockResolvedValue([
      { id: 'a', itemCount: 3, name: 'A', nameKey: 'a', owner: OwnerType.USER, ownerId: 'user-1' },
    ]);

    const result = await setup.execute({ accessibleOwners: archivedOwners, locale: 'pt-BR' });

    expect(result.presets.map((preset) => preset.key)).toEqual([
      'INTERNATIONAL',
      'DOMESTIC',
      'HOME',
    ]);
    expect(result.presets[0].name).toBe('Internacional');
    expect(result.items).toEqual([expect.objectContaining({ canWrite: false, itemCount: 3 })]);
    expect(templateSpies.listSummaries).toHaveBeenCalledWith([
      { owner: OwnerType.USER, ownerId: 'user-1' },
    ]);
  });
});
