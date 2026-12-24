import {
  routineTemplateFixture,
  routineTemplateTaskFixture,
} from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, templateSpies } from './index.mocks';

const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('GetRoutineTemplateUseCase', () => {
  it('SHOULD return the template with its tasks and the counts', async () => {
    templateSpies.findWithTasks.mockResolvedValue({
      tasks: [routineTemplateTaskFixture()],
      template: routineTemplateFixture(),
    });

    const result = await setup.execute({ accessibleOwners: owners, id: 'template-1' });

    expect(result.tasks).toHaveLength(1);
    expect(result.template).toMatchObject({ canWrite: true, taskCount: 1, taskPreview: ['Feed'] });
  });

  it('SHOULD answer 404 for a missing template and for another owner template', async () => {
    templateSpies.findWithTasks.mockResolvedValueOnce(null);
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    templateSpies.findWithTasks.mockResolvedValueOnce({
      tasks: [],
      template: routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'other' }),
    });
    await expect(setup.execute({ accessibleOwners: owners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });
});
