import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

function reader(
  routine: unknown,
  task: unknown = null,
  mark: unknown = null,
  request: unknown = null,
  template: unknown = null,
  room: unknown = null,
) {
  const client = {
    family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
    routine: { findUnique: jest.fn().mockResolvedValue(routine) },
    routineRoom: { findUnique: jest.fn().mockResolvedValue(room) },
    routineSwapRequest: { findUnique: jest.fn().mockResolvedValue(request) },
    routineTask: { findUnique: jest.fn().mockResolvedValue(task) },
    routineTaskMark: { findUnique: jest.fn().mockResolvedValue(mark) },
    routineTemplate: { findUnique: jest.fn().mockResolvedValue(template) },
    user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
  };

  return new ActivitySnapshotDatasource({ client } as unknown as Database);
}

describe('routine snapshots', () => {
  it('SHOULD describe a routine with its owner AND archived flag', async () => {
    const snapshot = await reader({
      _count: { tasks: 3 },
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
      fields: {
        archived: false,
        color: '#4F5BD5',
        description: 'Chores',
        name: 'House',
        taskCount: 3,
      },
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
      finance_recurrences: [
        {
          account: { name: 'Checking' },
          credit_card: null,
          next_occurrence_date: new Date('2027-09-12T00:00:00.000Z'),
          routine_ended_reason: null,
          status: 'ACTIVE',
          value: 35000,
        },
      ],
      frequency_interval: 1,
      frequency_kind: 'INTERVAL',
      frequency_unit: 'WEEK',
      id: 't-1',
      last_done_before: new Date('2026-08-12T00:00:00.000Z'),
      maintenance: true,
      name: 'Trash',
      notes: 'Wednesday',
      room: { name: 'Kitchen' },
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      schedule_mode: 'FROM_LAST_DONE',
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      stock_items: [
        {
          item: { description: 'Dog food' },
          quantity: { toString: () => '0.200' },
          unit: 'kilogram',
        },
        { item: { description: 'Soap' }, quantity: { toString: () => '2' }, unit: 'unit' },
      ],
      stock_mode: 'ASK',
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
        expensePlan: {
          endedReason: null,
          nextDate: '2027-09-12',
          source: 'Checking',
          status: 'ACTIVE',
          value: 35000,
        },
        lastDoneBefore: '2026-08-12',
        maintenance: true,
        roomName: 'Kitchen',
        routine: 'House',
        scheduleMode: 'FROM_LAST_DONE',
        stockItems: [
          { name: 'Dog food', quantity: '0.200', unit: 'kilogram' },
          { name: 'Soap', quantity: '2', unit: 'unit' },
        ],
        stockMode: 'ASK',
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
      finance_recurrences: [],
      id: 't-3',
      name: 'Dishes',
      rotation: {
        anchor_position: 1,
        members: [{ user: { name: 'Ana' } }, { user: { name: 'Bia' } }, { user: { name: 'Caio' } }],
        unit: 'WEEK',
      },
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      stock_items: [],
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
      finance_recurrences: [],
      id: 't-4',
      name: 'Trash',
      rotation: null,
      routine: { name: 'House', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      stock_items: [],
      time_of_day: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-4');

    expect(snapshot?.fields).toMatchObject({
      assignmentMode: 'ASSIGNEES',
      rotationMembers: [],
      rotationStart: null,
      rotationUnit: null,
    });
  });

  it('SHOULD carry the goal of a task (spec 191) or null without one', async () => {
    const base = {
      archived_at: null,
      assignees: [],
      finance_recurrences: [],
      id: 't-5',
      name: 'Water',
      rotation: null,
      routine: { name: 'Health', owner: 'USER', owner_id: 'u-1' },
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      stock_items: [],
      time_of_day: null,
    };
    const withGoal = await reader(null, {
      ...base,
      goal_amount: { toString: () => '8.00', valueOf: () => 8 },
      goal_step: { toString: () => '1.00', valueOf: () => 1 },
      goal_unit: 'GLASSES',
      goal_unit_label: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-5');
    const without = await reader(null, base).read(ActivityEntityType.ROUTINE_TASK, 't-5');

    expect(withGoal?.fields.goal).toEqual({
      amount: 8,
      step: 1,
      unit: 'GLASSES',
      unitLabel: null,
    });
    expect(without?.fields.goal).toBeNull();
  });

  it('SHOULD describe a task without a time AND answer null when it is gone', async () => {
    const snapshot = await reader(null, {
      archived_at: null,
      assignees: [],
      end_date: new Date('2027-01-01T00:00:00.000Z'),
      finance_recurrences: [],
      id: 't-2',
      name: 'Walk',
      routine: { name: 'Dogs', owner: 'USER', owner_id: 'u-1' },
      schedule_changed_on: new Date('2026-12-10T00:00:00.000Z'),
      start_date: new Date('2026-12-21T00:00:00.000Z'),
      stock_items: [],
      stock_mode: 'AUTO',
      time_of_day: null,
    }).read(ActivityEntityType.ROUTINE_TASK, 't-2');

    expect(snapshot?.fields).toMatchObject({
      endDate: '2027-01-01',
      scheduleChangedOn: '2026-12-10',
      stockItems: [],
      stockMode: 'AUTO',
      time: null,
    });
    await expect(reader(null).read(ActivityEntityType.ROUTINE_TASK, 'x')).resolves.toBeNull();
  });
});

describe('routine mark snapshots', () => {
  const row = {
    done_by: { name: 'Marina' },
    done_on: new Date('2026-12-21T00:00:00.000Z'),
    due_date: new Date('2026-12-24T00:00:00.000Z'),
    expense_row: { date: new Date('2027-03-12T00:00:00.000Z'), value: 35000 },
    id: 'm-1',
    marked_by: { name: 'Ana' },
    note: 'Changed the filter',
    points: 20,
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
        expense: { date: '2027-03-12', value: 35000 },
        markedBy: 'Ana',
        note: 'Changed the filter',
        points: 20,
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
      expense_row: null,
      marked_by: null,
      skip_reason: 'No time',
      skip_reason_key: 'NO_TIME',
      status: 'SKIPPED',
      turn_user: null,
      weight: null,
    }).read(ActivityEntityType.ROUTINE_TASK_MARK, 'm-1');

    expect(snapshot?.fields).toMatchObject({
      doneBy: null,
      expense: null,
      markedBy: null,
      skipReason: 'No time',
      skipReasonKey: 'NO_TIME',
      turn: null,
      weight: null,
    });
    await expect(reader(null).read(ActivityEntityType.ROUTINE_TASK_MARK, 'x')).resolves.toBeNull();
  });

  const requestRow = {
    due_date: new Date('2026-12-25T00:00:00.000Z'),
    family_id: 'f-1',
    id: 'q-1',
    kind: 'SWAP',
    message: 'Please',
    requester: { name: 'Pedro' },
    status: 'OPEN',
    swap_due_date: new Date('2026-12-26T00:00:00.000Z'),
    swap_task: { name: 'Litter box' },
    target: { name: 'Marina' },
    task: { name: 'Plants', routine: { name: 'House' } },
  };

  it('SHOULD describe a swap request with names only AND its family as the owner', async () => {
    const snapshot = await reader(null, null, null, requestRow).read(
      ActivityEntityType.ROUTINE_SWAP_REQUEST,
      'q-1',
    );

    expect(snapshot).toMatchObject({
      bookingDate: '2026-12-25',
      entityId: 'q-1',
      fields: {
        dueDate: '2026-12-25',
        kind: 'SWAP',
        message: 'Please',
        requester: 'Pedro',
        routine: 'House',
        status: 'OPEN',
        swapDueDate: '2026-12-26',
        swapTask: 'Litter box',
        target: 'Marina',
        task: 'Plants',
      },
      label: 'Plants',
      modules: [ActivityModule.ROUTINE],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
    expect(JSON.stringify(snapshot)).not.toContain('@');
  });

  it('SHOULD show null names for a PASS open to the family AND answer null for a missing request', async () => {
    const snapshot = await reader(null, null, null, {
      ...requestRow,
      kind: 'PASS',
      requester: null,
      swap_due_date: null,
      swap_task: null,
      target: null,
    }).read(ActivityEntityType.ROUTINE_SWAP_REQUEST, 'q-1');

    expect(snapshot?.fields).toMatchObject({
      requester: null,
      swapDueDate: null,
      swapTask: null,
      target: null,
    });
    await expect(
      reader(null).read(ActivityEntityType.ROUTINE_SWAP_REQUEST, 'x'),
    ).resolves.toBeNull();
  });

  const overrideTask = {
    assignees: [{ user: { name: 'Ana' } }],
    id: 't-1',
    name: 'Trash',
    routine: { name: 'House', owner: 'FAMILY', owner_id: 'f-1' },
    turn_overrides: [
      {
        previous_user: { name: 'Ana' },
        reason: 'Agreed',
        user: { name: 'Pedro' },
      },
    ],
  };

  it('SHOULD describe a turn override by the id "<taskId>:<dueDate>": task, date, from, to AND the reason', async () => {
    const snapshot = await reader(null, overrideTask).read(
      ActivityEntityType.ROUTINE_TURN_OVERRIDE,
      't-1:2026-12-25',
    );

    expect(snapshot).toMatchObject({
      bookingDate: '2026-12-25',
      entityId: 't-1:2026-12-25',
      fields: {
        dueDate: '2026-12-25',
        from: 'Ana',
        reason: 'Agreed',
        routine: 'House',
        task: 'Trash',
        to: 'Pedro',
      },
      label: 'Trash',
      owners: [{ ownerId: 'f-1', ownerType: 'FAMILY' }],
    });
  });

  it('SHOULD still describe the date WITHOUT an override (the single assignee, or no name for a rotation)', async () => {
    const without = { ...overrideTask, turn_overrides: [] };

    expect(
      (await reader(null, without).read(ActivityEntityType.ROUTINE_TURN_OVERRIDE, 't-1:2026-12-25'))
        ?.fields,
    ).toMatchObject({ from: null, reason: null, to: 'Ana' });
    expect(
      (
        await reader(null, { ...without, assignees: [] }).read(
          ActivityEntityType.ROUTINE_TURN_OVERRIDE,
          't-1:2026-12-25',
        )
      )?.fields.to,
    ).toBeNull();
  });

  it('SHOULD answer null for a malformed id AND a task that is gone', async () => {
    await expect(
      reader(null, overrideTask).read(ActivityEntityType.ROUTINE_TURN_OVERRIDE, 'nonsense'),
    ).resolves.toBeNull();
    await expect(
      reader(null, overrideTask).read(ActivityEntityType.ROUTINE_TURN_OVERRIDE, 't-1:not-a-day'),
    ).resolves.toBeNull();
    await expect(
      reader(null).read(ActivityEntityType.ROUTINE_TURN_OVERRIDE, 't-1:2026-12-25'),
    ).resolves.toBeNull();
  });
});

describe('routine template snapshots', () => {
  it('SHOULD describe a template with its owner AND task count', async () => {
    const snapshot = await reader(null, null, null, null, {
      _count: { tasks: 7 },
      id: 'tpl-1',
      name: 'Pet care',
      owner: 'FAMILY',
      owner_id: 'f-1',
    }).read(ActivityEntityType.ROUTINE_TEMPLATE, 'tpl-1');

    expect(snapshot).toMatchObject({
      entityId: 'tpl-1',
      entityType: 'ROUTINE_TEMPLATE',
      fields: { name: 'Pet care', owner: 'FAMILY', taskCount: 7 },
      label: 'Pet care',
      modules: [ActivityModule.ROUTINE],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
  });

  it('SHOULD answer null for a template that is gone', async () => {
    await expect(reader(null).read(ActivityEntityType.ROUTINE_TEMPLATE, 'x')).resolves.toBeNull();
  });
});

describe('routine room snapshots', () => {
  it('SHOULD describe a room with its look AND owner, AND answer null when it is gone', async () => {
    const snapshot = await reader(null, null, null, null, null, {
      color: '#2E7D32',
      icon: 'silverware-fork-knife',
      id: 'room-1',
      name: 'Kitchen',
      owner: 'FAMILY',
      owner_id: 'f-1',
      position: 2,
    }).read(ActivityEntityType.ROUTINE_ROOM, 'room-1');

    expect(snapshot).toMatchObject({
      entityId: 'room-1',
      entityType: 'ROUTINE_ROOM',
      fields: { color: '#2E7D32', icon: 'silverware-fork-knife', name: 'Kitchen', position: 2 },
      label: 'Kitchen',
      modules: [ActivityModule.ROUTINE],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
    await expect(reader(null).read(ActivityEntityType.ROUTINE_ROOM, 'x')).resolves.toBeNull();
  });
});

describe('routine points snapshots (spec 189)', () => {
  function pointsReader(client: Record<string, unknown>) {
    return new ActivitySnapshotDatasource({
      client: {
        family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
        ...client,
      },
    } as unknown as Database);
  }

  it('SHOULD describe the points settings of a family AND answer null when there is no row', async () => {
    const found = pointsReader({
      routinePointsSettings: {
        findUnique: jest.fn().mockResolvedValue({
          enabled: true,
          family: { name: 'Family' },
          family_id: 'f-1',
          goal_points: 1500,
          goal_reward: 'Dinner out',
        }),
      },
    });

    await expect(
      found.read(ActivityEntityType.ROUTINE_POINTS_SETTINGS, 'f-1'),
    ).resolves.toMatchObject({
      entityId: 'f-1',
      fields: { enabled: true, goalPoints: 1500, goalReward: 'Dinner out' },
      label: 'Family',
      owners: [{ ownerId: 'f-1', ownerType: 'FAMILY' }],
    });
    await expect(
      pointsReader({
        routinePointsSettings: { findUnique: jest.fn().mockResolvedValue(null) },
      }).read(ActivityEntityType.ROUTINE_POINTS_SETTINGS, 'x'),
    ).resolves.toBeNull();
  });

  it('SHOULD describe a reward AND a redemption with names only', async () => {
    const reader2 = pointsReader({
      routineReward: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            archived_at: new Date('2027-01-02T00:00:00.000Z'),
            description: null,
            family_id: 'f-1',
            id: 'w-1',
            name: 'Movie',
            points: 30,
          })
          .mockResolvedValueOnce(null),
      },
      routineRewardRedemption: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            family_id: 'f-1',
            id: 'q-1',
            note: null,
            points: 30,
            refuse_reason: null,
            requested_by_name: 'Ana',
            resolved_by_name: null,
            reward_name: 'Movie',
            status: 'REQUESTED',
          })
          .mockResolvedValueOnce(null),
      },
    });

    await expect(reader2.read(ActivityEntityType.ROUTINE_REWARD, 'w-1')).resolves.toMatchObject({
      fields: { archived: true, name: 'Movie', points: 30 },
      label: 'Movie',
    });
    await expect(reader2.read(ActivityEntityType.ROUTINE_REWARD, 'x')).resolves.toBeNull();
    await expect(
      reader2.read(ActivityEntityType.ROUTINE_REWARD_REDEMPTION, 'q-1'),
    ).resolves.toMatchObject({
      fields: { points: 30, requestedBy: 'Ana', reward: 'Movie', status: 'REQUESTED' },
      label: 'Movie',
    });
    await expect(
      reader2.read(ActivityEntityType.ROUTINE_REWARD_REDEMPTION, 'x'),
    ).resolves.toBeNull();
  });

  it('SHOULD describe a comment with the mentions rendered by name AND a former author', async () => {
    const comments = {
      routineOccurrenceComment: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            author: null,
            body: 'oi @{u2} e @{u9}',
            due_date: new Date('2026-12-23T00:00:00.000Z'),
            id: 'c-1',
            mentions: [{ user: { id: 'u2', name: 'Ana' } }],
            task: { name: 'Lixo', routine: { name: 'Casa', owner: 'FAMILY', owner_id: 'f-1' } },
          })
          .mockResolvedValueOnce(null),
      },
    };
    const snapshotReader = new ActivitySnapshotDatasource({
      client: {
        ...comments,
        family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
      },
    } as unknown as Database);

    await expect(
      snapshotReader.read(ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT, 'c-1'),
    ).resolves.toMatchObject({
      bookingDate: '2026-12-23',
      fields: { author: null, dueDate: '2026-12-23', task: 'Lixo', text: 'oi @Ana e @Ex-membro' },
      label: 'Lixo',
    });
    await expect(
      snapshotReader.read(ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT, 'x'),
    ).resolves.toBeNull();
  });
});
