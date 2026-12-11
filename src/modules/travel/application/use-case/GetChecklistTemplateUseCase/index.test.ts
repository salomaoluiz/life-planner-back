import { NotFoundException } from '@nestjs/common';

import {
  archivedOwners,
  checklistTemplateFixture,
  owners,
  setup,
  templateSpies,
} from './index.mocks';

describe('GetChecklistTemplateUseCase', () => {
  it('SHOULD return the template with canWrite', async () => {
    await expect(setup.execute({ accessibleOwners: owners, id: 'tpl-1' })).resolves.toMatchObject({
      canWrite: true,
      template: { id: 'tpl-1' },
    });
    await expect(
      setup.execute({ accessibleOwners: archivedOwners, id: 'tpl-1' }),
    ).resolves.toMatchObject({
      canWrite: false,
    });
  });
  it('SHOULD answer 404 for a template of another owner AND a missing one', async () => {
    templateSpies.findById.mockResolvedValue(checklistTemplateFixture({ ownerId: 'other' }));
    await expect(setup.execute({ accessibleOwners: owners, id: 'tpl-1' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    templateSpies.findById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
