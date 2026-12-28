import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners,
  frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [5, 1, 3] },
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
        frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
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
});
