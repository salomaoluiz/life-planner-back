import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  routineTemplateFixture,
  routineTemplateTaskFixture,
} from '../mocks/routineTemplate.fixture';
import { templateItemData, toTemplateView } from './index';

describe('RoutineTemplateEntity', () => {
  const data = { taskCount: 3, taskPreview: ['A', 'B', 'C'] };

  it('SHOULD be writable by default and read only for an archived family', () => {
    const template = routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

    expect(toTemplateView(template, data, []).canWrite).toBe(true);
    expect(
      toTemplateView(template, data, [
        { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
      ]).canWrite,
    ).toBe(false);
  });

  it('SHOULD carry the counts and the preview', () => {
    expect(toTemplateView(routineTemplateFixture(), data, [])).toMatchObject(data);
  });

  it('SHOULD count the tasks and preview the first 3 by position', () => {
    const tasks = ['D', 'B', 'A', 'C'].map((name, index) =>
      routineTemplateTaskFixture({ name, position: 3 - index }),
    );

    expect(templateItemData(tasks)).toEqual({ taskCount: 4, taskPreview: ['C', 'A', 'B'] });
  });
});
