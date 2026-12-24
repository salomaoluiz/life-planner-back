import { RoutineAssignmentMode, RoutineFrequencyKind } from '@routine/domain/enum';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';

import { MEMBERS, rotationTask, timedTask } from './fixtures';
import { recipientsOf, swappedAway } from './index';

const NONE = new Map<string, { userId: string }>();

describe('recipientsOf', () => {
  it('SHOULD give a personal task to the routine owner', () => {
    expect(
      recipientsOf({
        dueDate: '2026-12-24',
        memberIds: new Set(),
        overrides: NONE,
        task: timedTask({}, true),
      }),
    ).toEqual({ ownerUserId: 'ana', userIds: ['ana'], whose: 'PERSONAL' });
  });

  it('SHOULD give a single assignee the task', () => {
    const task = timedTask({ assigneeIds: ['bia'] });

    expect(
      recipientsOf({ dueDate: '2026-12-24', memberIds: MEMBERS, overrides: NONE, task }),
    ).toEqual({
      ownerUserId: 'bia',
      userIds: ['bia'],
      whose: 'MINE',
    });
  });

  it('SHOULD follow the rotation turn of the date', () => {
    const result = recipientsOf({
      dueDate: '2026-12-22',
      memberIds: MEMBERS,
      overrides: NONE,
      task: rotationTask(),
    });

    expect(result.userIds).toEqual(['bia']);
    expect(result.whose).toBe('MINE');
  });

  it('SHOULD let an override beat the rotation', () => {
    const task = rotationTask();
    const overrides = new Map([[ownerKey(task.id, '2026-12-22'), { userId: 'caio' }]]);

    expect(
      recipientsOf({ dueDate: '2026-12-22', memberIds: MEMBERS, overrides, task }).userIds,
    ).toEqual(['caio']);
  });

  it('SHOULD keep the assignees that are still members when there are several', () => {
    const task = timedTask({ assigneeIds: ['ana', 'bia', 'zed'] });

    expect(
      recipientsOf({ dueDate: '2026-12-24', memberIds: MEMBERS, overrides: NONE, task }),
    ).toEqual({
      ownerUserId: null,
      userIds: ['ana', 'bia'],
      whose: 'SEVERAL',
    });
  });

  it('SHOULD give a task without assignees to every member', () => {
    const result = recipientsOf({
      dueDate: '2026-12-24',
      memberIds: MEMBERS,
      overrides: NONE,
      task: timedTask(),
    });

    expect(result.whose).toBe('ANY_MEMBER');
    expect(result.userIds.sort()).toEqual(['ana', 'bia', 'caio']);
  });

  it('SHOULD give nobody when the owner left the family', () => {
    const task = timedTask({ assigneeIds: ['zed'] });

    expect(
      recipientsOf({ dueDate: '2026-12-24', memberIds: MEMBERS, overrides: NONE, task }).userIds,
    ).toEqual([]);
  });

  it('SHOULD ignore an override on a TIMES_PER_WEEK task', () => {
    const task = timedTask({
      assigneeIds: ['ana'],
      assignmentMode: RoutineAssignmentMode.ASSIGNEES,
      frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 3 },
    });
    const overrides = new Map([[ownerKey(task.id, '2026-12-24'), { userId: 'bia' }]]);

    expect(
      recipientsOf({ dueDate: '2026-12-24', memberIds: MEMBERS, overrides, task }).userIds,
    ).toEqual(['ana']);
  });
});

describe('swappedAway', () => {
  const task = timedTask({ assigneeIds: ['ana'] });

  it('SHOULD name the taker when the computed owner is the user', () => {
    const overrides = new Map([[ownerKey(task.id, '2026-12-24'), { userId: 'bia' }]]);

    expect(swappedAway({ dueDate: '2026-12-24', overrides, task, userId: 'ana' })).toEqual({
      takenById: 'bia',
    });
  });

  it('SHOULD be null without an override or when the user is not the computed owner', () => {
    const overrides = new Map([[ownerKey(task.id, '2026-12-24'), { userId: 'bia' }]]);

    expect(swappedAway({ dueDate: '2026-12-24', overrides: NONE, task, userId: 'ana' })).toBeNull();
    expect(swappedAway({ dueDate: '2026-12-24', overrides, task, userId: 'caio' })).toBeNull();
    expect(swappedAway({ dueDate: '2026-12-24', overrides, task, userId: 'bia' })).toBeNull();
  });
});
