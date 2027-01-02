import {
  rotationOf,
  routineFixture,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { roomFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineStockMode,
} from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { markSpies, roomSpies, setup, spies, stockSpies, swaps } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const base = {
  accessibleOwners,
  clock: { minutes: 600, today: '2026-12-23' },
  loadMemberIds: async () => ['user-1', 'user-2'],
  taskId: 'task-1',
  userId: 'user-1',
};

function code(value: string) {
  return { response: expect.objectContaining({ code: value }) };
}

beforeEach(() => {
  spies.findTaskById.mockResolvedValue(taskFixture());
  spies.findRoutineById.mockResolvedValue(routineFixture());
  spies.updateTask.mockResolvedValue(taskFixture());
});

describe('UpdateRoutineTaskUseCase', () => {
  describe('scheduleChangedOn (spec 182)', () => {
    function sentKeys(): Record<string, unknown> {
      return spies.updateTask.mock.calls[0][1] as Record<string, unknown>;
    }

    it('SHOULD set today when the frequency moves the due dates', async () => {
      await setup.execute({
        ...base,
        frequency: {
          interval: 1,
          kind: RoutineFrequencyKind.INTERVAL,
          unit: RecurrenceUnit.WEEK,
          weekdays: [2, 4],
        },
      });

      expect(sentKeys().scheduleChangedOn).toBe('2026-12-23');
    });

    it('SHOULD set today when the start date changes', async () => {
      await setup.execute({ ...base, startDate: '2026-12-22' });

      expect(sentKeys().scheduleChangedOn).toBe('2026-12-23');
    });

    it.each([
      ['name', { name: 'Other' }],
      ['notes', { notes: 'x' }],
      ['end date', { endDate: '2027-02-01' }],
      ['time', { time: { kind: 'ANY' } }],
      [
        'same frequency',
        {
          frequency: {
            interval: 1,
            kind: RoutineFrequencyKind.INTERVAL,
            unit: RecurrenceUnit.WEEK,
            weekdays: [5, 3, 1],
          },
        },
      ],
    ])('SHOULD NOT set it for %s', async (_name, change) => {
      await setup.execute({ ...base, ...change } as never);

      expect(sentKeys()).not.toHaveProperty('scheduleChangedOn');
    });

    it('SHOULD NOT set it for a weight change on a family routine', async () => {
      spies.findRoutineById.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );
      await setup.execute({ ...base, weight: 3 });

      expect(sentKeys()).not.toHaveProperty('scheduleChangedOn');
    });

    it('SHOULD NOT set it when archiving', async () => {
      await setup.execute({ ...base, archived: true });

      expect(spies.updateTask).toHaveBeenCalledWith('task-1', { archivedAt: expect.any(Date) });
    });
  });

  it('SHOULD send only the fields that came (partial update keeps the rest)', async () => {
    await setup.execute({ ...base, name: 'New name' });

    expect(spies.updateTask).toHaveBeenCalledWith('task-1', {
      assigneeIds: undefined,
      endDate: undefined,
      expectedAssigneeIds: undefined,
      frequency: undefined,
      name: 'New name',
      notes: undefined,
      startDate: undefined,
      time: undefined,
      weight: undefined,
    });
    expect(spies.existsTaskName).toHaveBeenCalledWith('routine-1', 'New name', 'task-1');
  });

  it('SHOULD replace frequency, time AND assignees in full', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await setup.execute({
      ...base,
      assigneeIds: ['user-2'],
      frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
      time: { kind: 'ANY' },
    });

    expect(spies.updateTask).toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({
        assigneeIds: ['user-2'],
        frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
        time: { kind: 'ANY' },
      }),
    );
  });

  it('SHOULD clear the end date when the task becomes ONCE', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ endDate: '2027-01-31' }));

    await setup.execute({ ...base, frequency: { kind: 'ONCE' } });

    expect(spies.updateTask).toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({ endDate: null }),
    );
  });

  it('SHOULD check the dates against the stored ones', async () => {
    await expect(setup.execute({ ...base, endDate: '2026-12-01' })).rejects.toMatchObject(
      code('TASK_DATES_INVALID'),
    );
    await expect(setup.execute({ ...base, startDate: '2030-01-01' })).resolves.toBeDefined();
  });

  it('SHOULD answer the frequency, time, assignee AND name codes', async () => {
    await expect(
      setup.execute({ ...base, frequency: { interval: 0, kind: 'INTERVAL', unit: 'DAY' } }),
    ).rejects.toMatchObject(code('FREQUENCY_INVALID'));
    await expect(setup.execute({ ...base, time: { kind: 'X' } })).rejects.toMatchObject(
      code('TIME_INVALID'),
    );
    await expect(setup.execute({ ...base, assigneeIds: ['user-2'] })).rejects.toMatchObject(
      code('ASSIGNEE_NOT_ALLOWED'),
    );

    spies.existsTaskName.mockResolvedValue(true);
    await expect(setup.execute({ ...base, name: 'Other' })).rejects.toMatchObject(
      code('TASK_NAME_TAKEN'),
    );
  });

  it('SHOULD refuse an edit of an archived task with TASK_ARCHIVED', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject(
      code('TASK_ARCHIVED'),
    );
  });

  it('SHOULD refuse any edit when the routine is archived', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject(
      code('ROUTINE_ARCHIVED'),
    );
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('ROUTINE_ARCHIVED'),
    );
  });

  it('SHOULD archive a task AND be idempotent', async () => {
    await setup.execute({ ...base, archived: true });
    expect(spies.updateTask).toHaveBeenCalledWith('task-1', { archivedAt: expect.any(Date) });

    spies.updateTask.mockClear();
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));
    await setup.execute({ ...base, archived: true });
    expect(spies.updateTask).not.toHaveBeenCalled();
  });

  it('SHOULD reactivate checking the name AND the limit', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));

    await setup.execute({ ...base, archived: false });
    expect(spies.updateTask).toHaveBeenCalledWith('task-1', { archivedAt: null });

    spies.existsTaskName.mockResolvedValueOnce(true);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('TASK_NAME_TAKEN'),
    );

    spies.countActiveTasks.mockResolvedValueOnce(100);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('TASK_LIMIT'),
    );
  });

  it('SHOULD answer 404 for a missing task AND 400 for an empty update', async () => {
    spies.findTaskById.mockResolvedValue(null);
    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject({ status: 404 });
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 400 });
  });

  describe('rotation (spec 175)', () => {
    const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
    async function members(): Promise<string[]> {
      return ['user-1', 'user-2', 'user-3'];
    }
    const inRotation = taskFixture({
      assignmentMode: RoutineAssignmentMode.ROTATION,
      rotation: rotationOf(['user-1', 'user-2', 'user-3']),
    });

    beforeEach(() => {
      spies.findRoutineById.mockResolvedValue(family);
    });

    it('SHOULD switch ASSIGNEES to a rotation: anchor on today (Wednesday is due), assignees cleared', async () => {
      spies.findTaskById.mockResolvedValue(taskFixture({ assigneeIds: ['user-1'] }));

      await setup.execute({
        ...base,
        loadMemberIds: members,
        rotation: {
          memberIds: ['user-2', 'user-3'],
          startMemberId: 'user-3',
          unit: RoutineRotationUnit.WEEK,
        },
      });

      expect(spies.updateTask).toHaveBeenCalledWith(
        'task-1',
        expect.objectContaining({
          assigneeIds: [],
          rotation: {
            anchorDate: '2026-12-23',
            anchorPosition: 1,
            memberIds: ['user-2', 'user-3'],
            unit: RoutineRotationUnit.WEEK,
          },
        }),
      );
    });

    it('SHOULD anchor on the next due day when today is not due', async () => {
      await setup.execute({
        ...base,
        clock: { minutes: 600, today: '2026-12-24' },
        loadMemberIds: members,
        rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.OCCURRENCE },
      });

      expect(spies.updateTask.mock.calls[0][1].rotation).toMatchObject({
        anchorDate: '2026-12-25',
        anchorPosition: 0,
      });
    });

    it('SHOULD switch back to ASSIGNEES with rotation null AND the sent assignees', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({
        ...base,
        assigneeIds: ['user-2'],
        loadMemberIds: members,
        rotation: null,
      });

      expect(spies.updateTask).toHaveBeenCalledWith(
        'task-1',
        expect.objectContaining({ assigneeIds: ['user-2'], rotation: null }),
      );
    });

    it('SHOULD leave nobody assigned (any member) when rotation null comes without assignees', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({ ...base, loadMemberIds: members, rotation: null });

      expect(spies.updateTask.mock.calls[0][1]).toMatchObject({ rotation: null });
    });

    it.each([
      [
        'ROTATION_NOT_ALLOWED on a personal routine',
        'ROTATION_NOT_ALLOWED',
        routineFixture(),
        { rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_WITH_ASSIGNEES',
        'ROTATION_WITH_ASSIGNEES',
        family,
        {
          assigneeIds: ['user-1'],
          rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.WEEK },
        },
      ],
      [
        'ROTATION_MEMBERS_COUNT',
        'ROTATION_MEMBERS_COUNT',
        family,
        { rotation: { memberIds: ['user-1'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_MEMBER_DUPLICATED',
        'ROTATION_MEMBER_DUPLICATED',
        family,
        { rotation: { memberIds: ['user-1', 'user-1'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_MEMBER_NOT_MEMBER',
        'ROTATION_MEMBER_NOT_MEMBER',
        family,
        { rotation: { memberIds: ['user-1', 'user-9'], unit: RoutineRotationUnit.WEEK } },
      ],
      [
        'ROTATION_START_INVALID',
        'ROTATION_START_INVALID',
        family,
        {
          rotation: {
            memberIds: ['user-1', 'user-2'],
            startMemberId: 'user-3',
            unit: RoutineRotationUnit.WEEK,
          },
        },
      ],
      [
        'ROTATION_UNIT_INVALID for TIMES_PER_WEEK',
        'ROTATION_UNIT_INVALID',
        family,
        {
          frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
          rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.MONTH },
        },
      ],
      [
        'ROTATION_NOT_ALLOWED when the frequency becomes ONCE',
        'ROTATION_NOT_ALLOWED',
        family,
        {
          frequency: { kind: 'ONCE' },
          rotation: { memberIds: ['user-1', 'user-2'], unit: RoutineRotationUnit.WEEK },
        },
      ],
    ])('SHOULD answer %s', async (_name, expected, routine, body) => {
      spies.findRoutineById.mockResolvedValue(routine);

      await expect(
        setup.execute({ ...base, loadMemberIds: members, ...body } as never),
      ).rejects.toMatchObject(code(expected));
    });

    it('SHOULD refuse ONCE on a rotation task that is not switched back', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await expect(setup.execute({ ...base, frequency: { kind: 'ONCE' } })).rejects.toMatchObject(
        code('ROTATION_NOT_ALLOWED'),
      );
    });

    it('SHOULD refuse TIMES_PER_WEEK on a rotation task whose unit is not WEEK', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await expect(
        setup.execute({ ...base, frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 3 } }),
      ).rejects.toMatchObject(code('ROTATION_UNIT_INVALID'));
    });

    it('SHOULD refuse assignees on a task that stays in rotation', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await expect(setup.execute({ ...base, assigneeIds: ['user-1'] })).rejects.toMatchObject(
        code('ROTATION_WITH_ASSIGNEES'),
      );
    });

    it('SHOULD leave the rotation untouched on a name, note, time or end date edit', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({ ...base, endDate: '2027-06-01', name: 'Other' });

      expect(spies.updateTask.mock.calls[0][1]).not.toHaveProperty('rotation');
    });

    it('SHOULD re-anchor on a frequency edit keeping the person who has the new anchor date', async () => {
      // Mon/Wed/Fri [user-1, user-2, user-3] anchored Monday 21: Wednesday 23 is user-2.
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({
        ...base,
        frequency: { interval: 1, kind: 'INTERVAL', unit: 'DAY' },
      });

      expect(spies.updateTask.mock.calls[0][1].rotation).toEqual({
        anchorDate: '2026-12-23',
        anchorPosition: 1,
        memberIds: ['user-1', 'user-2', 'user-3'],
        unit: RoutineRotationUnit.OCCURRENCE,
      });
    });

    it('SHOULD re-anchor when the start date changes AND not when only the end date does', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({ ...base, startDate: '2026-12-28' });
      expect(spies.updateTask.mock.calls[0][1].rotation).toMatchObject({
        anchorDate: '2026-12-28',
      });

      spies.updateTask.mockClear();
      await setup.execute({ ...base, endDate: '2027-02-01' });
      expect(spies.updateTask.mock.calls[0][1]).not.toHaveProperty('rotation');
    });

    it('SHOULD keep today person after a pure reorder (the form pre-fills the start member)', async () => {
      spies.findTaskById.mockResolvedValue(inRotation);

      await setup.execute({
        ...base,
        loadMemberIds: members,
        rotation: {
          memberIds: ['user-3', 'user-2', 'user-1'],
          startMemberId: 'user-2',
          unit: RoutineRotationUnit.OCCURRENCE,
        },
      });

      expect(spies.updateTask.mock.calls[0][1].rotation).toEqual({
        anchorDate: '2026-12-23',
        anchorPosition: 1,
        memberIds: ['user-3', 'user-2', 'user-1'],
        unit: RoutineRotationUnit.OCCURRENCE,
      });
    });
  });

  describe('weight (spec 176)', () => {
    const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

    it('SHOULD update the weight alone on a family task AND leave it untouched when absent', async () => {
      spies.findRoutineById.mockResolvedValue(family);

      await setup.execute({ ...base, weight: 5 });
      await setup.execute({ ...base, name: 'Other' });

      expect(spies.updateTask.mock.calls[0][1]).toMatchObject({ weight: 5 });
      expect(spies.updateTask.mock.calls[1][1].weight).toBeUndefined();
    });

    it.each([0, 6, 2.5])(
      'SHOULD refuse the weight %p with WEIGHT_INVALID (also personal)',
      async (weight) => {
        await expect(setup.execute({ ...base, weight })).rejects.toMatchObject(
          code('WEIGHT_INVALID'),
        );
        expect(spies.updateTask).not.toHaveBeenCalled();
      },
    );

    it('SHOULD refuse a personal weight that differs from the stored one AND accept the stored one', async () => {
      await expect(setup.execute({ ...base, weight: 4 })).rejects.toMatchObject(
        code('WEIGHT_NOT_ALLOWED'),
      );
      await expect(setup.execute({ ...base, weight: 2 })).resolves.toBeDefined();
    });

    it('SHOULD forward expectedAssigneeIds to the repository', async () => {
      spies.findRoutineById.mockResolvedValue(family);

      await setup.execute({
        ...base,
        assigneeIds: ['user-2'],
        expectedAssigneeIds: ['user-1'],
      });

      expect(spies.updateTask.mock.calls[0][1]).toMatchObject({
        assigneeIds: ['user-2'],
        expectedAssigneeIds: ['user-1'],
      });
    });
  });

  describe('swap requests and overrides (spec 177)', () => {
    function family() {
      return spies.findRoutineById.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );
    }
    function single(overrides = {}) {
      return taskFixture({ assigneeIds: ['user-1'], ...overrides });
    }

    beforeEach(() => {
      family();
      spies.findTaskById.mockResolvedValue(single());
    });

    it('SHOULD cancel the OPEN requests as TASK_EDITED when the assignees change', async () => {
      spies.updateTask.mockResolvedValue(single({ assigneeIds: ['user-2'] }));

      await setup.execute({ ...base, assigneeIds: ['user-2'] });

      expect(swaps.cancelOpenForTask).toHaveBeenCalledWith('task-1', 'TASK_EDITED');
      expect(swaps.deleteOverridesOutsideSchedule).toHaveBeenCalledWith(
        'task-1',
        expect.any(Function),
      );
    });

    it('SHOULD cancel them when the frequency, the start date or the rotation change', async () => {
      spies.updateTask.mockResolvedValue(
        single({
          frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
        }),
      );
      await setup.execute({
        ...base,
        frequency: { interval: 2, kind: 'INTERVAL', unit: 'DAY' },
      });

      spies.updateTask.mockResolvedValue(single({ startDate: '2026-12-22' }));
      await setup.execute({ ...base, startDate: '2026-12-22' });

      spies.findTaskById.mockResolvedValue(
        taskFixture({
          assignmentMode: RoutineAssignmentMode.ROTATION,
          rotation: rotationOf(['user-1', 'user-2']),
        }),
      );
      spies.updateTask.mockResolvedValue(
        taskFixture({
          assignmentMode: RoutineAssignmentMode.ROTATION,
          rotation: rotationOf(['user-2', 'user-1']),
        }),
      );
      await setup.execute({
        ...base,
        rotation: { memberIds: ['user-2', 'user-1'], unit: RoutineRotationUnit.OCCURRENCE },
      });

      expect(swaps.cancelOpenForTask).toHaveBeenCalledTimes(3);
    });

    it('SHOULD keep requests and overrides when only the name, note, time or weight change', async () => {
      spies.updateTask.mockResolvedValue(single({ name: 'New name', notes: 'x', weight: 3 }));

      await setup.execute({ ...base, name: 'New name', notes: 'x', weight: 3 });

      expect(swaps.cancelOpenForTask).not.toHaveBeenCalled();
      expect(swaps.deleteOverridesOutsideSchedule).not.toHaveBeenCalled();
    });

    it('SHOULD delete the overrides no longer due when the end date moves, keeping the requests', async () => {
      spies.updateTask.mockResolvedValue(single({ endDate: '2026-12-24' }));

      await setup.execute({ ...base, endDate: '2026-12-24' });

      expect(swaps.cancelOpenForTask).not.toHaveBeenCalled();

      const isStillValid = swaps.deleteOverridesOutsideSchedule.mock.calls[0][1];

      expect(isStillValid(overrideFixture({ dueDate: '2026-12-23', userId: 'user-2' }))).toBe(true);
      expect(isStillValid(overrideFixture({ dueDate: '2026-12-25', userId: 'user-2' }))).toBe(
        false,
      );
      // A user who is no longer a member of the family loses the override too.
      expect(isStillValid(overrideFixture({ dueDate: '2026-12-23', userId: 'user-9' }))).toBe(
        false,
      );
    });

    it('SHOULD cancel the OPEN requests when the task is archived AND leave the overrides', async () => {
      spies.updateTask.mockResolvedValue(single({ archivedAt: new Date() }));

      await setup.execute({ ...base, archived: true });

      expect(swaps.cancelOpenForTask).toHaveBeenCalledWith('task-1', 'TASK_EDITED');
      expect(swaps.deleteOverridesOutsideSchedule).not.toHaveBeenCalled();
    });

    it('SHOULD NOT touch swap rows on reactivation or on a personal routine', async () => {
      spies.findTaskById.mockResolvedValue(single({ archivedAt: new Date() }));
      spies.updateTask.mockResolvedValue(single());
      await setup.execute({ ...base, archived: false });

      spies.findRoutineById.mockResolvedValue(routineFixture());
      spies.findTaskById.mockResolvedValue(single());
      spies.updateTask.mockResolvedValue(
        single({ assigneeIds: ['user-1'], startDate: '2026-12-22' }),
      );
      await setup.execute({ ...base, startDate: '2026-12-22' });

      expect(swaps.cancelOpenForTask).not.toHaveBeenCalled();
      expect(swaps.deleteOverridesOutsideSchedule).not.toHaveBeenCalled();
    });
  });

  describe('rooms, mode and maintenance (spec 185)', () => {
    const monthly: TaskFrequency = {
      interval: 3,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.MONTH,
    };
    function floatingTask(overrides = {}) {
      return taskFixture({
        frequency: monthly,
        lastDoneBefore: '2026-08-12',
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        startDate: '2026-08-12',
        ...overrides,
      });
    }
    function sent() {
      return spies.updateTask.mock.calls[0][1] as Record<string, unknown>;
    }

    it('SHOULD check the room belongs to the owner only when it is sent (AC 196)', async () => {
      roomSpies.findById.mockResolvedValue(roomFixture());
      await setup.execute({ ...base, roomId: 'room-1' });
      expect(sent().roomId).toBe('room-1');

      roomSpies.findById.mockResolvedValue(roomFixture({ ownerId: 'other' }));
      await expect(setup.execute({ ...base, roomId: 'room-2' })).rejects.toMatchObject(
        code('ROOM_NOT_IN_OWNER'),
      );

      roomSpies.findById.mockClear();
      await setup.execute({ ...base, name: 'Other', roomId: null });
      expect(roomSpies.findById).not.toHaveBeenCalled();
    });

    it('SHOULD store the maintenance choice AND clear it with null', async () => {
      await setup.execute({ ...base, maintenance: false });
      expect(sent().maintenance).toBe(false);

      spies.updateTask.mockClear();
      await setup.execute({ ...base, maintenance: null });
      expect(sent().maintenance).toBeNull();
    });

    it('SHOULD refuse WEEK x1 with weekdays when switching to the mode (AC 201)', async () => {
      await expect(
        setup.execute({ ...base, scheduleMode: RoutineScheduleMode.FROM_LAST_DONE }),
      ).rejects.toMatchObject(code('SCHEDULE_MODE_NOT_ALLOWED'));
    });

    it('SHOULD refuse weekdays sent with the mode AND accept WEEK x2 without weekdays', async () => {
      await expect(
        setup.execute({
          ...base,
          frequency: { interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1] },
          scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
        }),
      ).rejects.toMatchObject(code('FREQUENCY_INVALID'));

      await setup.execute({
        ...base,
        frequency: { interval: 2, kind: 'INTERVAL', unit: 'WEEK' },
        scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
      });
      expect(sent().scheduleMode).toBe(RoutineScheduleMode.FROM_LAST_DONE);
    });

    it('SHOULD refuse TIMES_PER_WEEK on a task that counts from the last time done', async () => {
      spies.findTaskById.mockResolvedValue(floatingTask());

      await expect(
        setup.execute({ ...base, frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 } }),
      ).rejects.toMatchObject(code('SCHEDULE_MODE_NOT_ALLOWED'));
    });

    it('SHOULD set schedule_changed_on when the mode changes AND cancel the swap requests', async () => {
      spies.findRoutineById.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );
      spies.findTaskById.mockResolvedValue(
        taskFixture({ assigneeIds: ['user-1'], frequency: monthly }),
      );
      spies.updateTask.mockResolvedValue(floatingTask({ assigneeIds: ['user-1'] }));
      markSpies.findTaskMarks.mockResolvedValue([]);

      await setup.execute({ ...base, scheduleMode: RoutineScheduleMode.FROM_LAST_DONE });

      expect(sent().scheduleChangedOn).toBe('2026-12-23');
      // Nothing to count from: the task starts today.
      expect(sent().startDate).toBe('2026-12-23');
      expect(swaps.cancelOpenForTask).toHaveBeenCalledWith('task-1', 'TASK_EDITED');
    });

    it('SHOULD require the weekdays when a WEEK task goes back to the calendar', async () => {
      spies.findTaskById.mockResolvedValue(
        floatingTask({
          frequency: {
            interval: 2,
            kind: RoutineFrequencyKind.INTERVAL,
            unit: RecurrenceUnit.WEEK,
            weekdays: [],
          },
        }),
      );

      await expect(
        setup.execute({ ...base, scheduleMode: RoutineScheduleMode.CALENDAR }),
      ).rejects.toMatchObject(code('FREQUENCY_INVALID'));

      await setup.execute({
        ...base,
        frequency: { interval: 2, kind: 'INTERVAL', unit: 'WEEK', weekdays: [2] },
        scheduleMode: RoutineScheduleMode.CALENDAR,
      });
      // The last time done is cleared with the mode.
      expect(sent().lastDoneBefore).toBeNull();
    });

    it('SHOULD ignore the last time done once the task has a mark', async () => {
      spies.findTaskById.mockResolvedValue(floatingTask());
      markSpies.findTaskMarks.mockResolvedValue([markFixture({ dueDate: '2026-11-12' })]);

      await setup.execute({ ...base, lastDoneBefore: '2026-09-01' });

      expect('lastDoneBefore' in sent()).toBe(false);
    });

    it('SHOULD edit the last time done of a task with no mark AND pull the start date back', async () => {
      spies.findTaskById.mockResolvedValue(floatingTask());

      await setup.execute({ ...base, lastDoneBefore: '2026-07-01' });

      expect(sent()).toEqual(
        expect.objectContaining({
          lastDoneBefore: '2026-07-01',
          scheduleChangedOn: '2026-12-23',
          startDate: '2026-07-01',
        }),
      );

      spies.updateTask.mockClear();
      await setup.execute({ ...base, lastDoneBefore: '2026-09-01' });
      expect(sent().startDate).toBeUndefined();
    });

    it('SHOULD refuse a last time done in the future or 11 years ago', async () => {
      spies.findTaskById.mockResolvedValue(floatingTask());

      for (const lastDoneBefore of ['2026-12-24', '2015-12-22']) {
        await expect(setup.execute({ ...base, lastDoneBefore })).rejects.toMatchObject(
          code('LAST_DONE_INVALID'),
        );
      }

      spies.findTaskById.mockResolvedValue(taskFixture());
      await expect(setup.execute({ ...base, lastDoneBefore: '2026-09-01' })).rejects.toMatchObject(
        code('LAST_DONE_INVALID'),
      );
    });

    it('SHOULD refuse a task with a rotation by month when it switches to the mode', async () => {
      spies.findTaskById.mockResolvedValue(
        taskFixture({
          assignmentMode: RoutineAssignmentMode.ROTATION,
          frequency: monthly,
          rotation: { ...rotationOf(['user-1', 'user-2']), unit: RoutineRotationUnit.MONTH },
        }),
      );
      spies.findRoutineById.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );

      await expect(
        setup.execute({ ...base, scheduleMode: RoutineScheduleMode.FROM_LAST_DONE }),
      ).rejects.toMatchObject(code('ROTATION_UNIT_NOT_ALLOWED'));
    });

    it('SHOULD answer a floating task with its open date from the latest mark', async () => {
      const task = floatingTask();

      spies.findTaskById.mockResolvedValue(task);
      spies.updateTask.mockResolvedValue(task);
      markSpies.findTaskMarks.mockResolvedValue([
        markFixture({ doneOn: '2026-12-20', dueDate: '2026-11-12' }),
      ]);

      const result = await setup.execute({ ...base, name: 'Other' });

      expect(result.floating?.anchor).toBe('2026-12-20');
    });
  });
});

describe('UpdateRoutineTaskUseCase stock links (spec 186)', () => {
  const facts = new Map([['item-a', { owner: 'USER', ownerId: 'user-1', unit: 'liter' as const }]]);

  it('SHOULD replace the whole list and re-store the unit of the item (AC 168)', async () => {
    const task = await setup.execute({
      ...base,
      stockFacts: facts,
      stockItems: [{ itemId: 'item-a', quantity: '0.5' }],
      stockMode: 'ASK',
    } as never);

    expect(spies.updateTask.mock.calls[0][1]).toEqual(
      expect.objectContaining({ stockMode: 'ASK' }),
    );
    expect(stockSpies.replaceLinks).toHaveBeenCalledWith('task-1', [
      { itemId: 'item-a', position: 0, quantity: 0.5, unit: 'liter' },
    ]);
    expect(task.stockLinks).toEqual([
      { itemId: 'item-a', position: 0, quantity: 0.5, unit: 'liter' },
    ]);
  });

  it('SHOULD remove every link with an empty list AND keep them when the list is omitted', async () => {
    await setup.execute({ ...base, stockItems: [] });

    expect(stockSpies.replaceLinks).toHaveBeenCalledWith('task-1', []);

    stockSpies.replaceLinks.mockClear();
    await setup.execute({ ...base, name: 'Other' });

    expect(stockSpies.replaceLinks).not.toHaveBeenCalled();
  });

  it('SHOULD accept a mode alone and answer the link codes before any write', async () => {
    await setup.execute({ ...base, stockMode: RoutineStockMode.AUTO });

    expect(stockSpies.replaceLinks).not.toHaveBeenCalled();

    spies.updateTask.mockClear();
    await expect(
      setup.execute({ ...base, stockFacts: facts, stockItems: [{ itemId: 'zzz', quantity: 1 }] }),
    ).rejects.toMatchObject(code('STOCK_ITEM_NOT_FOUND'));
    expect(spies.updateTask).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a link write on an archived family', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );

    await expect(setup.execute({ ...base, stockItems: [] })).rejects.toBeDefined();
    expect(stockSpies.replaceLinks).not.toHaveBeenCalled();
  });
});

describe('UpdateRoutineTaskUseCase goal (spec 191)', () => {
  const goal = { amountCents: 800, stepCents: 100, unit: RoutineGoalUnit.GLASSES, unitLabel: null };

  it('SHOULD write the goal and report the change', async () => {
    spies.updateTask.mockResolvedValue(taskFixture({ goal }));

    const result = await setup.execute({
      ...base,
      goal: { amount: 8, unit: RoutineGoalUnit.GLASSES },
    });

    expect(spies.updateTask.mock.calls[0][1]).toMatchObject({ goal });
    expect(result.goalChanged).toEqual({ after: goal, before: null });
  });

  it('SHOULD clear the goal with null and keep nothing else', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ goal }));
    spies.updateTask.mockResolvedValue(taskFixture());

    const result = await setup.execute({ ...base, goal: null });

    expect(spies.updateTask.mock.calls[0][1]).toMatchObject({ goal: null });
    expect(result.goalChanged).toEqual({ after: null, before: goal });
  });

  it('SHOULD not report a change when the goal stays the same', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ goal }));
    spies.updateTask.mockResolvedValue(taskFixture({ goal }));

    const result = await setup.execute({ ...base, name: 'Other' });

    expect(result.goalChanged).toBeUndefined();
    expect(spies.updateTask.mock.calls[0][1]).not.toHaveProperty('goal');
  });

  it('SHOULD refuse editing the frequency of a goal task to ONCE', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ goal }));

    await expect(setup.execute({ ...base, frequency: { kind: 'ONCE' } })).rejects.toMatchObject(
      code('GOAL_FREQUENCY_NOT_ALLOWED'),
    );
    expect(spies.updateTask).not.toHaveBeenCalled();
  });

  it('SHOULD accept dropping the goal together with the frequency change', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ goal }));

    await expect(
      setup.execute({ ...base, frequency: { kind: 'ONCE' }, goal: null }),
    ).resolves.toBeDefined();
  });
});
