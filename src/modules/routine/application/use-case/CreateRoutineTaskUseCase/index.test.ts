import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { roomFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { RoutineGoalUnit, RoutineRotationUnit, RoutineScheduleMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { roomSpies, setup, spies, stockSpies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners,
  clock: { minutes: 600, today: '2026-12-23' },
  frequency: { interval: 1, kind: 'INTERVAL', unit: RoutineRotationUnit.WEEK, weekdays: [5, 1, 3] },
  loadMemberIds: async () => ['user-1', 'user-2'],
  name: ' Trash ',
  routineId: 'routine-1',
  startDate: '2026-12-21',
  time: { kind: 'EXACT', time: '20:00' },
  userId: 'user-1',
};
const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

function code(value: string) {
  return { response: expect.objectContaining({ code: value }) };
}

beforeEach(() => {
  spies.findRoutineById.mockResolvedValue(routineFixture());
  spies.createTask.mockResolvedValue(taskFixture());
});

describe('CreateRoutineTaskUseCase', () => {
  it('SHOULD create a personal task storing no assignee (owner only is accepted)', async () => {
    await setup.execute({ ...base, assigneeIds: ['user-1'] });

    expect(spies.createTask).toHaveBeenCalledWith(
      'routine-1',
      {
        assigneeIds: [],
        endDate: null,
        frequency: {
          interval: 1,
          kind: 'INTERVAL',
          unit: RoutineRotationUnit.WEEK,
          weekdays: [1, 3, 5],
        },
        name: 'Trash',
        notes: null,
        startDate: '2026-12-21',
        time: { kind: 'EXACT', time: '20:00' },
      },
      'user-1',
    );
  });

  it('SHOULD keep the distinct accepted members on a family task', async () => {
    spies.findRoutineById.mockResolvedValue(family);

    await setup.execute({ ...base, assigneeIds: ['user-1', 'user-2'] });

    expect(spies.createTask).toHaveBeenCalledWith(
      'routine-1',
      expect.objectContaining({ assigneeIds: ['user-1', 'user-2'] }),
      'user-1',
    );
  });

  it('SHOULD answer the assignee codes', async () => {
    await expect(setup.execute({ ...base, assigneeIds: ['user-2'] })).rejects.toMatchObject(
      code('ASSIGNEE_NOT_ALLOWED'),
    );

    spies.findRoutineById.mockResolvedValue(family);
    await expect(setup.execute({ ...base, assigneeIds: ['user-9'] })).rejects.toMatchObject(
      code('ASSIGNEE_NOT_MEMBER'),
    );
    await expect(
      setup.execute({ ...base, assigneeIds: ['user-1', 'user-1'] }),
    ).rejects.toMatchObject(code('ASSIGNEE_DUPLICATED'));
  });

  it('SHOULD answer FREQUENCY_INVALID, TIME_INVALID AND TASK_DATES_INVALID', async () => {
    await expect(
      setup.execute({ ...base, frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 7 } }),
    ).rejects.toMatchObject(code('FREQUENCY_INVALID'));
    await expect(setup.execute({ ...base, time: { kind: 'EXACT' } })).rejects.toMatchObject(
      code('TIME_INVALID'),
    );
    await expect(setup.execute({ ...base, endDate: '2026-12-01' })).rejects.toMatchObject(
      code('TASK_DATES_INVALID'),
    );
    await expect(
      setup.execute({ ...base, endDate: '2027-01-01', frequency: { kind: 'ONCE' } }),
    ).rejects.toMatchObject(code('TASK_DATES_INVALID'));
  });

  it('SHOULD answer TASK_NAME_TAKEN AND TASK_LIMIT at 100 (99 is fine)', async () => {
    spies.existsTaskName.mockResolvedValueOnce(true);
    await expect(setup.execute(base)).rejects.toMatchObject(code('TASK_NAME_TAKEN'));

    spies.countActiveTasks.mockResolvedValueOnce(99);
    await expect(setup.execute(base)).resolves.toBeDefined();

    spies.countActiveTasks.mockResolvedValueOnce(100);
    await expect(setup.execute(base)).rejects.toMatchObject(code('TASK_LIMIT'));
  });

  it('SHOULD answer ROUTINE_ARCHIVED, 422 on an archived family AND 404', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));
    await expect(setup.execute(base)).rejects.toMatchObject(code('ROUTINE_ARCHIVED'));

    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 422 });

    spies.findRoutineById.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD answer 400 for a body without frequency', async () => {
    await expect(setup.execute({ ...base, frequency: undefined } as never)).rejects.toMatchObject({
      status: 400,
    });
  });

  describe('rotation (spec 175)', () => {
    async function members(): Promise<string[]> {
      return ['user-1', 'user-2', 'user-3'];
    }
    const rotation = {
      memberIds: ['user-2', 'user-1'],
      startMemberId: 'user-1',
      unit: RoutineRotationUnit.WEEK,
    };

    beforeEach(() => {
      spies.findRoutineById.mockResolvedValue(family);
    });

    it('SHOULD create with a rotation anchored on today when due AND no assignees', async () => {
      await setup.execute({ ...base, loadMemberIds: members, rotation });

      expect(spies.createTask).toHaveBeenCalledWith(
        'routine-1',
        expect.objectContaining({
          assigneeIds: [],
          rotation: {
            anchorDate: '2026-12-23',
            anchorPosition: 1,
            memberIds: ['user-2', 'user-1'],
            unit: RoutineRotationUnit.WEEK,
          },
        }),
        'user-1',
      );
    });

    it('SHOULD anchor on the next due day when created on a Thursday', async () => {
      await setup.execute({
        ...base,
        clock: { minutes: 600, today: '2026-12-24' },
        loadMemberIds: members,
        rotation,
      });

      expect(spies.createTask.mock.calls[0][1].rotation.anchorDate).toBe('2026-12-25');
    });

    it('SHOULD start with the first member when startMemberId is absent', async () => {
      await setup.execute({
        ...base,
        loadMemberIds: members,
        rotation: { memberIds: ['user-2', 'user-3'], unit: RoutineRotationUnit.OCCURRENCE },
      });

      expect(spies.createTask.mock.calls[0][1].rotation.anchorPosition).toBe(0);
    });

    it('SHOULD not add a rotation key without a rotation', async () => {
      await setup.execute(base);

      expect(spies.createTask.mock.calls[0][1]).not.toHaveProperty('rotation');
    });

    it.each([
      ['ROTATION_NOT_ALLOWED', { frequency: { kind: 'ONCE' } }],
      ['ROTATION_WITH_ASSIGNEES', { assigneeIds: ['user-1'] }],
      [
        'ROTATION_MEMBERS_COUNT',
        { rotation: { memberIds: ['user-1'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_MEMBER_DUPLICATED',
        { rotation: { memberIds: ['user-1', 'user-1'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_MEMBER_NOT_MEMBER',
        { rotation: { memberIds: ['user-1', 'user-9'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_START_INVALID',
        {
          rotation: {
            memberIds: ['user-1', 'user-2'],
            startMemberId: 'user-3',
            unit: RoutineRotationUnit.WEEK,
          },
        },
      ],
      [
        'ROTATION_UNIT_INVALID',
        {
          frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
          rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.MONTH },
        },
      ],
    ])('SHOULD answer %s', async (expected, body) => {
      await expect(
        setup.execute({ ...base, loadMemberIds: members, rotation, ...body } as never),
      ).rejects.toMatchObject(code(expected));
    });

    it('SHOULD answer ROTATION_NOT_ALLOWED on a personal routine', async () => {
      spies.findRoutineById.mockResolvedValue(routineFixture());

      await expect(setup.execute({ ...base, rotation })).rejects.toMatchObject(
        code('ROTATION_NOT_ALLOWED'),
      );
    });

    it('SHOULD refuse the anchor fields of the client with 400', async () => {
      await expect(
        setup.execute({
          ...base,
          rotation: { ...rotation, anchorDate: '2026-12-21' },
        } as never),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('SHOULD answer ROTATION_MEMBERS_COUNT (not 400) for 21 members', async () => {
      const many = Array.from({ length: 21 }, (_, index) => `m${index}`);

      await expect(
        setup.execute({
          ...base,
          loadMemberIds: async () => many,
          rotation: { memberIds: many, unit: RoutineRotationUnit.WEEK },
        }),
      ).rejects.toMatchObject(code('ROTATION_MEMBERS_COUNT'));
    });
  });

  describe('weight (spec 176)', () => {
    it('SHOULD store the weight of a family task AND leave it to the default when absent', async () => {
      spies.findRoutineById.mockResolvedValue(family);

      await setup.execute({ ...base, weight: 4 });
      await setup.execute({ ...base });

      expect(spies.createTask.mock.calls[0][1]).toMatchObject({ weight: 4 });
      expect(spies.createTask.mock.calls[1][1]).not.toHaveProperty('weight');
    });

    it.each([0, 6, 2.5])(
      'SHOULD refuse the weight %p with WEIGHT_INVALID (also personal)',
      async (weight) => {
        await expect(setup.execute({ ...base, weight })).rejects.toMatchObject(
          code('WEIGHT_INVALID'),
        );
        spies.findRoutineById.mockResolvedValue(family);
        await expect(setup.execute({ ...base, weight })).rejects.toMatchObject(
          code('WEIGHT_INVALID'),
        );
      },
    );

    it('SHOULD refuse a personal weight 3 AND accept a personal weight 2', async () => {
      await expect(setup.execute({ ...base, weight: 3 })).rejects.toMatchObject(
        code('WEIGHT_NOT_ALLOWED'),
      );
      await expect(setup.execute({ ...base, weight: 2 })).resolves.toBeDefined();
      expect(spies.createTask).toHaveBeenCalledTimes(1);
    });
  });
});

describe('CreateRoutineTaskUseCase (spec 185)', () => {
  const monthly = { interval: 3, kind: 'INTERVAL', unit: 'MONTH' };
  const floating = {
    ...base,
    frequency: monthly,
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: undefined,
  };

  it('SHOULD store the room of the owner AND refuse one of another owner (AC 196)', async () => {
    roomSpies.findById.mockResolvedValue(roomFixture());
    await setup.execute({ ...base, roomId: 'room-1' });
    expect(spies.createTask).toHaveBeenCalledWith(
      'routine-1',
      expect.objectContaining({ roomId: 'room-1' }),
      'user-1',
    );
    expect(roomSpies.findById).toHaveBeenCalledTimes(1);

    roomSpies.findById.mockResolvedValue(
      roomFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(setup.execute({ ...base, roomId: 'room-9' })).rejects.toMatchObject(
      code('ROOM_NOT_IN_OWNER'),
    );

    roomSpies.findById.mockResolvedValue(null);
    await expect(setup.execute({ ...base, roomId: 'room-9' })).rejects.toMatchObject(
      code('ROOM_NOT_IN_OWNER'),
    );
  });

  it('SHOULD not read a room when roomId is absent or null', async () => {
    await setup.execute({ ...base, roomId: null });
    await setup.execute(base);

    expect(roomSpies.findById).not.toHaveBeenCalled();
  });

  it('SHOULD default the start date to the last time done (AC 197)', async () => {
    spies.createTask.mockResolvedValue(
      taskFixture({ scheduleMode: RoutineScheduleMode.FROM_LAST_DONE }),
    );

    await setup.execute({ ...floating, lastDoneBefore: '2026-08-12' });

    expect(spies.createTask).toHaveBeenCalledWith(
      'routine-1',
      expect.objectContaining({
        frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' },
        lastDoneBefore: '2026-08-12',
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: '2026-08-12',
      }),
      'user-1',
    );
  });

  it('SHOULD default the start date to today without a last time done AND return the open date', async () => {
    spies.createTask.mockResolvedValue(
      taskFixture({
        frequency: { interval: 3, kind: 'INTERVAL', unit: 'MONTH' } as never,
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: '2026-12-23',
      }),
    );

    const task = await setup.execute(floating);

    expect(spies.createTask.mock.calls[0][1].startDate).toBe('2026-12-23');
    expect(task.floating).toEqual({
      anchor: null,
      closedSinceRotation: 0,
      markDates: new Set(),
    });
  });

  it('SHOULD accept WEEK x2 without weekdays AND refuse weekdays with the mode (AC 201)', async () => {
    await setup.execute({
      ...floating,
      frequency: { interval: 2, kind: 'INTERVAL', unit: 'WEEK' },
    });
    expect(spies.createTask.mock.calls[0][1].frequency).toEqual({
      interval: 2,
      kind: 'INTERVAL',
      unit: 'WEEK',
      weekdays: [],
    });

    await expect(
      setup.execute({
        ...floating,
        frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3] },
      }),
    ).rejects.toMatchObject(code('FREQUENCY_INVALID'));
  });

  it('SHOULD refuse TIMES_PER_WEEK and ONCE with the mode', async () => {
    for (const frequency of [{ kind: 'TIMES_PER_WEEK', timesPerWeek: 2 }, { kind: 'ONCE' }]) {
      await expect(setup.execute({ ...floating, frequency })).rejects.toMatchObject(
        code('SCHEDULE_MODE_NOT_ALLOWED'),
      );
    }
  });

  it('SHOULD refuse a last time done in the future, 11 years ago or without the mode', async () => {
    for (const lastDoneBefore of ['2026-12-24', '2015-12-22']) {
      await expect(setup.execute({ ...floating, lastDoneBefore })).rejects.toMatchObject(
        code('LAST_DONE_INVALID'),
      );
    }

    await expect(setup.execute({ ...base, lastDoneBefore: '2026-08-12' })).rejects.toMatchObject(
      code('LAST_DONE_INVALID'),
    );
    await expect(
      setup.execute({ ...floating, lastDoneBefore: '2016-12-23' }),
    ).resolves.toBeDefined();
  });

  it('SHOULD require the start date of a calendar task', async () => {
    await expect(setup.execute({ ...base, startDate: undefined })).rejects.toThrow();
  });

  it('SHOULD store the maintenance choice only when sent', async () => {
    await setup.execute({ ...base, maintenance: false });
    expect(spies.createTask.mock.calls[0][1].maintenance).toBe(false);

    await setup.execute({ ...base, maintenance: null });
    expect(spies.createTask.mock.calls[1][1].maintenance).toBeNull();

    await setup.execute(base);
    expect('maintenance' in spies.createTask.mock.calls[2][1]).toBe(false);
  });

  it('SHOULD refuse a rotation by week or month on a task counting from the last time done', async () => {
    spies.findRoutineById.mockResolvedValue(family);

    await expect(
      setup.execute({
        ...floating,
        rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.WEEK },
      }),
    ).rejects.toMatchObject(code('ROTATION_UNIT_NOT_ALLOWED'));

    await setup.execute({
      ...floating,
      lastDoneBefore: '2026-11-12',
      rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.OCCURRENCE },
    });

    expect(spies.createTask.mock.calls[0][1].rotation.anchorDate).toBe('2027-02-12');
  });
});

describe('CreateRoutineTaskUseCase stock links (spec 186)', () => {
  const facts = new Map([
    ['item-a', { owner: 'USER', ownerId: 'user-1', unit: 'kilogram' as const }],
    ['item-b', { owner: 'USER', ownerId: 'user-1', unit: 'unit' as const }],
    ['item-fam', { owner: 'FAMILY', ownerId: 'fam-1', unit: 'unit' as const }],
  ]);

  it('SHOULD store the mode, the quantities, the item units and the positions', async () => {
    const task = await setup.execute({
      ...base,
      stockFacts: facts,
      stockItems: [
        { itemId: 'item-a', quantity: '0.200' },
        { itemId: 'item-b', quantity: 2 },
      ],
      stockMode: 'ASK',
    } as never);

    expect(spies.createTask.mock.calls[0][1]).toEqual(
      expect.objectContaining({ stockMode: 'ASK' }),
    );
    expect(stockSpies.replaceLinks).toHaveBeenCalledWith('task-1', [
      { itemId: 'item-a', position: 0, quantity: 0.2, unit: 'kilogram' },
      { itemId: 'item-b', position: 1, quantity: 2, unit: 'unit' },
    ]);
    expect(task.stockLinks).toHaveLength(2);
  });

  it('SHOULD leave the links alone and the mode out when the body sends none', async () => {
    await setup.execute(base);

    expect(stockSpies.replaceLinks).not.toHaveBeenCalled();
    expect(spies.createTask.mock.calls[0][1]).not.toHaveProperty('stockMode');
  });

  it('SHOULD answer the link codes before writing anything (AC 163)', async () => {
    await expect(
      setup.execute({
        ...base,
        stockFacts: facts,
        stockItems: [{ itemId: 'item-fam', quantity: 1 }],
      } as never),
    ).rejects.toMatchObject(code('STOCK_ITEM_NOT_IN_OWNER'));
    await expect(
      setup.execute({ ...base, stockFacts: facts, stockItems: [{ itemId: 'nope', quantity: 1 }] }),
    ).rejects.toMatchObject(code('STOCK_ITEM_NOT_FOUND'));
    await expect(
      setup.execute({
        ...base,
        stockFacts: facts,
        stockItems: [
          { itemId: 'item-a', quantity: 1 },
          { itemId: 'item-a', quantity: 1 },
        ],
      }),
    ).rejects.toMatchObject(code('STOCK_LINK_DUPLICATE'));
    await expect(
      setup.execute({
        ...base,
        stockFacts: facts,
        stockItems: [{ itemId: 'item-b', quantity: 1.5 }],
      }),
    ).rejects.toMatchObject(code('STOCK_QUANTITY_INVALID'));
    await expect(
      setup.execute({
        ...base,
        stockFacts: facts,
        stockItems: Array.from({ length: 6 }, () => ({ itemId: 'item-a', quantity: 1 })),
      }),
    ).rejects.toMatchObject(code('STOCK_LINK_LIMIT'));
    expect(spies.createTask).not.toHaveBeenCalled();
    expect(stockSpies.replaceLinks).not.toHaveBeenCalled();
  });
});

describe('CreateRoutineTaskUseCase goal (spec 191)', () => {
  const goal = { amount: 8, unit: RoutineGoalUnit.GLASSES };

  it('SHOULD store the goal of a personal INTERVAL task with the default step', async () => {
    await setup.execute({ ...base, goal });

    expect(spies.createTask).toHaveBeenCalledWith(
      'routine-1',
      expect.objectContaining({
        goal: { amountCents: 800, stepCents: 100, unit: RoutineGoalUnit.GLASSES, unitLabel: null },
      }),
      'user-1',
    );
  });

  it('SHOULD refuse a goal on a family routine with GOAL_PERSONAL_ONLY OWNER', async () => {
    spies.findRoutineById.mockResolvedValue(family);

    await expect(setup.execute({ ...base, goal })).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_PERSONAL_ONLY',
        details: { reason: 'OWNER' },
      }),
    });
    expect(spies.createTask).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a goal on TIMES_PER_WEEK with GOAL_FREQUENCY_NOT_ALLOWED', async () => {
    await expect(
      setup.execute({
        ...base,
        frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 3 },
        goal,
      }),
    ).rejects.toMatchObject(code('GOAL_FREQUENCY_NOT_ALLOWED'));
  });

  it('SHOULD refuse 1.5 glasses with GOAL_INVALID SCALE', async () => {
    await expect(
      setup.execute({ ...base, goal: { amount: 1.5, unit: RoutineGoalUnit.GLASSES } }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_INVALID',
        details: { field: 'amount', reason: 'SCALE' },
      }),
    });
  });
});
