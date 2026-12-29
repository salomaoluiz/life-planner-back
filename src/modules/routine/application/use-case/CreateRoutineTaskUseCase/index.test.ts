import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineRotationUnit } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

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
