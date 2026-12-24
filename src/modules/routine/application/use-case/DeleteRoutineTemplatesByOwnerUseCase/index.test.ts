import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

describe('DeleteRoutineTemplatesByOwnerUseCase', () => {
  it('SHOULD delegate to deleteByOwner and return the count', async () => {
    templateSpies.deleteByOwner.mockResolvedValue(4);

    await expect(setup.execute({ owner: OwnerType.FAMILY, ownerId: 'fam-1' })).resolves.toBe(4);
    expect(templateSpies.deleteByOwner).toHaveBeenCalledWith('FAMILY', 'fam-1');
  });

  it('SHOULD refuse an invalid input', async () => {
    await expect(setup.execute({ owner: OwnerType.USER, ownerId: '' })).rejects.toBeDefined();
  });
});
