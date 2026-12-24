import {
  routineTemplateFixture,
  routineTemplateTaskFixture,
} from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const found = { tasks: [routineTemplateTaskFixture()], template: routineTemplateFixture() };

describe('UpdateRoutineTemplateUseCase', () => {
  it('SHOULD rename and return the view with the counts', async () => {
    templateSpies.findWithTasks.mockResolvedValue(found);
    templateSpies.update.mockResolvedValue(routineTemplateFixture({ name: 'New' }));

    const result = await setup.execute({
      accessibleOwners: owners,
      id: 'template-1',
      name: ' New ',
    });

    expect(templateSpies.existsName).toHaveBeenCalledWith('USER', 'user-1', 'New', 'template-1');
    expect(templateSpies.update).toHaveBeenCalledWith('template-1', { name: 'New' });
    expect(result).toMatchObject({ name: 'New', taskCount: 1 });
  });

  it('SHOULD answer 409 for a taken name', async () => {
    templateSpies.findWithTasks.mockResolvedValue(found);
    templateSpies.existsName.mockResolvedValue(true);

    await expect(
      setup.execute({ accessibleOwners: owners, id: 'template-1', name: 'Dup' }),
    ).rejects.toMatchObject({ response: { code: 'ROUTINE_TEMPLATE_NAME_TAKEN' }, status: 409 });
    expect(templateSpies.update).not.toHaveBeenCalled();
  });

  it.each([null, ''])('SHOULD clear the description with %p', async (description) => {
    templateSpies.findWithTasks.mockResolvedValue(found);
    templateSpies.update.mockResolvedValue(routineTemplateFixture());

    await setup.execute({ accessibleOwners: owners, description, id: 'template-1' });

    expect(templateSpies.update).toHaveBeenCalledWith('template-1', { description: null });
    expect(templateSpies.existsName).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an empty update, a missing template and an archived family', async () => {
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'template-1' }),
    ).rejects.toBeDefined();

    templateSpies.findWithTasks.mockResolvedValueOnce(null);
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', name: 'A' }),
    ).rejects.toMatchObject({ status: 404 });

    templateSpies.findWithTasks.mockResolvedValueOnce({
      tasks: [],
      template: routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    });
    await expect(
      setup.execute({ accessibleOwners: owners, id: 'x', name: 'A' }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
