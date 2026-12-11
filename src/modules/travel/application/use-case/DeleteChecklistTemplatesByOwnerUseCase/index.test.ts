import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

describe('DeleteChecklistTemplatesByOwnerUseCase', () => {
  it('SHOULD delete the templates of the owner AND return the count', async () => {
    templateSpies.deleteByOwner.mockResolvedValue(3);

    await expect(setup.execute({ owner: OwnerType.FAMILY, ownerId: 'fam-1' })).resolves.toBe(3);
    expect(templateSpies.deleteByOwner).toHaveBeenCalledWith({
      owner: OwnerType.FAMILY,
      ownerId: 'fam-1',
    });
  });
});
