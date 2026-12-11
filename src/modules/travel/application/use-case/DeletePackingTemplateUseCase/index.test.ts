import { NotFoundException } from '@nestjs/common';

import {
  archivedOwners,
  owners,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

describe('DeletePackingTemplateUseCase', () => {
  it('SHOULD delete the template', async () => {
    templateSpies.findById.mockResolvedValue(packingTemplateFixture());

    await setup.execute({ accessibleOwners: owners, id: 'ptpl-1' });

    expect(templateSpies.deleteById).toHaveBeenCalledWith('ptpl-1');
  });
  it('SHOULD answer 404 AND refuse a read only owner', async () => {
    templateSpies.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    templateSpies.findById.mockResolvedValue(packingTemplateFixture());
    await expect(
      setup.execute({ accessibleOwners: archivedOwners, id: 'ptpl-1' }),
    ).rejects.toBeDefined();
    expect(templateSpies.deleteById).not.toHaveBeenCalled();
  });
});
