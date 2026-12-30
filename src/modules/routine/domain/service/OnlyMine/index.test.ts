import { RoutineAssignmentMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { isMine, MineOccurrence } from './index';

function occurrence(input: {
  assigneeIds?: string[];
  mode?: RoutineAssignmentMode;
  owner?: null | string;
  ownerType?: OwnerType;
}): MineOccurrence {
  return {
    ownerUserId: input.owner ?? null,
    task: {
      assigneeIds: input.assigneeIds ?? [],
      assignmentMode: input.mode ?? RoutineAssignmentMode.ASSIGNEES,
      routine: { ownerType: input.ownerType ?? OwnerType.FAMILY },
    },
  };
}

describe('OnlyMine.isMine', () => {
  const cases: Array<[string, MineOccurrence, boolean]> = [
    ['a personal routine', occurrence({ ownerType: OwnerType.USER }), true],
    [
      'a personal routine whatever the owner field says',
      occurrence({ owner: 'other', ownerType: OwnerType.USER }),
      true,
    ],
    ['a single assignee that is me', occurrence({ assigneeIds: ['me'], owner: 'me' }), true],
    [
      'a single assignee that is someone else',
      occurrence({ assigneeIds: ['x'], owner: 'x' }),
      false,
    ],
    [
      'a rotation turn that is mine',
      occurrence({ mode: RoutineAssignmentMode.ROTATION, owner: 'me' }),
      true,
    ],
    [
      'a rotation turn that is not mine',
      occurrence({ mode: RoutineAssignmentMode.ROTATION, owner: 'x' }),
      false,
    ],
    ['a rotation without a turn', occurrence({ mode: RoutineAssignmentMode.ROTATION }), false],
    ['a family task without assignee (any member)', occurrence({}), true],
    ['several assignees with me', occurrence({ assigneeIds: ['x', 'me'] }), true],
    ['several assignees without me', occurrence({ assigneeIds: ['x', 'y'] }), false],
    ['an override to me', occurrence({ assigneeIds: ['x'], owner: 'me' }), true],
    ['an override away from me', occurrence({ assigneeIds: ['me'], owner: 'x' }), false],
  ];

  it.each(cases)('SHOULD answer for %s', (_name, input, expected) => {
    expect(isMine(input, 'me')).toBe(expected);
  });
});
