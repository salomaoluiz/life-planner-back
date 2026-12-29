import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { isRoutineArchived, toSummaryView } from './index';

const data = { assigneeIds: ['u1'], taskCount: 2, taskPreview: ['A', 'B'] };

describe('RoutineEntity', () => {
  it('SHOULD tell an archived routine', () => {
    expect(isRoutineArchived(routineFixture())).toBe(false);
    expect(isRoutineArchived(routineFixture({ archivedAt: new Date() }))).toBe(true);
  });

  it('SHOULD show the assignee union only on a family routine', () => {
    const personal = toSummaryView(routineFixture(), data, []);
    const family = toSummaryView(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      data,
      [],
    );

    expect(personal.assigneeIds).toEqual([]);
    expect(family.assigneeIds).toEqual(['u1']);
  });

  it('SHOULD be read only on an archived family', () => {
    const routine = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
    const owners = [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }];

    expect(toSummaryView(routine, data, owners).readOnly).toBe(true);
    expect(toSummaryView(routine, data, []).readOnly).toBe(false);
  });
});
