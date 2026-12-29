import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

function reader(routine: unknown, task: unknown = null, mark: unknown = null) {
  const client = {
    family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
    routine: { findUnique: jest.fn().mockResolvedValue(routine) },
    routineTask: { findUnique: jest.fn().mockResolvedValue(task) },
    routineTaskMark: { findUnique: jest.fn().mockResolvedValue(mark) },
    user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
  };

  return new ActivitySnapshotDatasource({ client } as unknown as Database);
}

describe('routine snapshots', () => {
  it('SHOULD describe a routine with its owner AND archived flag', async () => {
    const snapshot = await reader({
      archived_at: null,
      color: '#4F5BD5',
      description: 'Chores',
      icon: 'clock-outline',
      id: 'r-1',
      name: 'House',
      owner: 'FAMILY',
      owner_id: 'f-1',
    }).read(ActivityEntityType.ROUTINE, 'r-1');

    expect(snapshot).toMatchObject({
      entityId: 'r-1',
      fields: { archived: false, color: '#4F5BD5', description: 'Chores', name: 'House' },
      label: 'House',
      modules: [ActivityModule.ROUTINE],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
  });

  it('SHOULD answer null for a routine that is gone', async () => {
    await expect(reader(null).read(ActivityEntityType.ROUTINE, 'x')).resolves.toBeNull();
  });

  it('SHOULD describe a task with the assignee names AND its routine', async () => {
    const snapshot = await reader(null, {
      archived_at: new Date('2026-12-22T00:00:00.000Z'),
      assignees: [{ user: { name: 'Zed' } }, { user: { name: 'Ana' } }],
      day_period: null,
      end_date: null,
      frequency_interval: 1,
      frequency_kind: 'INTERVAL',
      frequency_unit: 'WEEK',
      id: 't-1',
      name: 'Trash',
      notes: 'Wednesday',
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      time_kind: 'EXACT',
      time_of_day: new Date('1970-01-01T20:00:00.000Z'),
      times_per_week: null,
      weekdays: 21,
      weight: 4,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-1');

    expect(snapshot).toMatchObject({
      bookingDate: '2026-12-21',
      fields: {
        archived: true,
        assignees: ['Ana', 'Zed'],
        routine: 'House',
        time: '20:00',
        weekdays: 21,
        weight: 4,
      },
      label: 'Trash',
      owners: [{ ownerId: 'u-1', ownerName: 'Ana', ownerType: 'USER' }],
    });
  });

  it('SHOULD describe a rotation task with the ordered names, the start name AND the unit', async () => {
    const snapshot = await reader(null, {
      archived_at: null,
      assignees: [],
      assignment_mode: 'ROTATION',
      id: 't-3',
      name: 'Dishes',
      rotation: {
        anchor_position: 1,
        members: [{ user: { name: 'Ana' } }, { user: { name: 'Bia' } }, { user: { name: 'Caio' } }],
        unit: 'WEEK',
      },
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      time_of_day: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-3');

    expect(snapshot?.fields).toMatchObject({
      assignees: [],
      assignmentMode: 'ROTATION',
      rotationMembers: ['Ana', 'Bia', 'Caio'],
      rotationStart: 'Bia',
      rotationUnit: 'WEEK',
    });
  });

  it('SHOULD describe an ASSIGNEES task with the mode only', async () => {
    const snapshot = await reader(null, {
      archived_at: null,
      assignees: [],
      assignment_mode: 'ASSIGNEES',
      id: 't-4',
      name: 'Trash',
      rotation: null,
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      time_of_day: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-4');

    expect(snapshot?.fields).toMatchObject({
      assignmentMode: 'ASSIGNEES',
      rotationMembers: [],
      rotationStart: null,
      rotationUnit: null,
    });
  });

  it('SHOULD describe a task without a time AND answer null when it is gone', async () => {
    const snapshot = await reader(null, {
      archived_at: null,
      assignees: [],
      end_date: new Date('2027-01-01T00:00:00.000Z'),
      id: 't-2',
      name: 'Walk',
      routine: { name: 'Dogs', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      time_of_day: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-2');

    expect(snapshot?.fields).toMatchObject({ endDate: '2027-01-01', time: null });
    await expect(reader(null).read(ActivityEntityType.ROUTINE_TASK, 'x')).resolves.toBeNull();
  });
});

describe('routine mark snapshots', () => {
  const row = {
    done_by: { name: 'Marina' },
    done_on: new Date('2026-12-21T00:00:00.000Z'),
    due_date: new Date('2026-12-24T00:00:00.000Z'),
    id: 'm-1',
    marked_by: { name: 'Ana' },
    skip_reason: null,
    skip_reason_key: null,
    status: 'DONE',
    task: { name: 'Trash', routine: { name: 'House', owner: 'USER', owner_id: 'u-1' } },
    turn_user: { name: 'Pedro' },
    weight: 3,
  };

  it('SHOULD describe a mark with names only', async () => {
    const snapshot = await reader(null, null, row).read(
      ActivityEntityType.ROUTINE_TASK_MARK,
      'm-1',
    );

    expect(snapshot).toMatchObject({
      bookingDate: '2026-12-24',
      entityId: 'm-1',
      fields: {
        doneBy: 'Marina',
        doneOn: '2026-12-21',
        dueDate: '2026-12-24',
        markedBy: 'Ana',
        routine: 'House',
        status: 'DONE',
        task: 'Trash',
        turn: 'Pedro',
        weight: 3,
      },
      label: 'Trash',
      modules: [ActivityModule.ROUTINE],
      owners: [{ ownerId: 'u-1', ownerType: 'USER' }],
    });
  });

  it('SHOULD show null names when the users are gone AND answer null for a missing mark', async () => {
    const snapshot = await reader(null, null, {
      ...row,
      done_by: null,
      marked_by: null,
      skip_reason: 'No time',
      skip_reason_key: 'NO_TIME',
      status: 'SKIPPED',
      turn_user: null,
      weight: null,
    }).read(ActivityEntityType.ROUTINE_TASK_MARK, 'm-1');

    expect(snapshot?.fields).toMatchObject({
      doneBy: null,
      markedBy: null,
      skipReason: 'No time',
      skipReasonKey: 'NO_TIME',
      turn: null,
      weight: null,
    });
    await expect(reader(null).read(ActivityEntityType.ROUTINE_TASK_MARK, 'x')).resolves.toBeNull();
  });
});
