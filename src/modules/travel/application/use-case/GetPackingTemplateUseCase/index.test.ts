import { NotFoundException } from '@nestjs/common';

import {
  archivedOwners,
  owners,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

describe('GetPackingTemplateUseCase', () => {
  it('SHOULD return the template with canWrite', async () => {
    templateSpies.findById.mockResolvedValue(packingTemplateFixture());

    await expect(setup.execute({ accessibleOwners: owners, id: 'ptpl-1' })).resolves.toMatchObject({
      canWrite: true,
    });
    await expect(
      setup.execute({ accessibleOwners: archivedOwners, id: 'ptpl-1' }),
    ).resolves.toMatchObject({ canWrite: false });
  });
  it('SHOULD answer 404 for a missing template AND one of another owner', async () => {
    templateSpies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    templateSpies.findById.mockResolvedValueOnce(
      packingTemplateFixture({ ownerId: 'someone-else' }),
    );
    await expect(setup.execute({ accessibleOwners: owners, id: 'ptpl-1' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
