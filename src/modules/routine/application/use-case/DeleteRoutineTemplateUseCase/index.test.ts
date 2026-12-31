import { routineTemplateFixture } from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('DeleteRoutineTemplateUseCase', () => {
  it('SHOULD delete a template of a writable owner', async () => {
    templateSpies.findById.mockResolvedValue(routineTemplateFixture());

    await setup.execute({ accessibleOwners: owners, id: 'template-1' });

    expect(templateSpies.delete).toHaveBeenCalledWith('template-1');
  });

  it('SHOULD answer 404 for a missing or unreadable template', async () => {
    templateSpies.findById.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    templateSpies.findById.mockResolvedValueOnce(
      routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'other' }),
    );
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });
    expect(templateSpies.delete).not.toHaveBeenCalled();
  });

  it('SHOULD answer 422 for a template of an archived family', async () => {
    templateSpies.findById.mockResolvedValue(
      routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );

    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 422,
    });
    expect(templateSpies.delete).not.toHaveBeenCalled();
  });
});
