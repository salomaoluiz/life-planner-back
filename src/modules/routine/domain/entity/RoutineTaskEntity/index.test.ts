import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';

import { isTaskArchived } from './index';

describe('RoutineTaskEntity', () => {
  it('SHOULD count a task as archived when it or its routine is archived', () => {
    const now = new Date();

    expect(isTaskArchived(taskFixture(), routineFixture())).toBe(false);
    expect(isTaskArchived(taskFixture({ archivedAt: now }), routineFixture())).toBe(true);
    expect(isTaskArchived(taskFixture(), routineFixture({ archivedAt: now }))).toBe(true);
  });
});
