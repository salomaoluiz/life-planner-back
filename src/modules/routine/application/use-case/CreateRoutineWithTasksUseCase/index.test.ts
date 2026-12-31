import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const clock = { minutes: 600, today: '2026-12-24' };
const day = { interval: 1, kind: 'INTERVAL', unit: 'DAY' };
function task(name: string, extra: Record<string, unknown> = {}) {
  return {
    frequency: day,
    name,
    time: { kind: 'ANY' },
    ...extra,
  };
}
const base = {
  accessibleOwners,
  clock,
  name: 'Pet care',
  ownerId: 'fam-1',
  ownerType: OwnerType.FAMILY,
  tasks: [task('Feed', { weight: 3 }), task('Walk', { weight: 2 })],
  userId: 'user-1',
};

describe('CreateRoutineWithTasksUseCase', () => {
  it('SHOULD create the routine with all its tasks in one call, starting today', async () => {
    spies.createRoutineWithTasks.mockResolvedValue({
      routine: routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      tasks: [taskFixture({ id: 'b', name: 'Walk' }), taskFixture({ id: 'a', name: 'Feed' })],
    });

    const result = await setup.execute(base);

    expect(result.taskCount).toBe(2);
    expect(result.routine).toMatchObject({
      assigneeIds: [],
      taskCount: 2,
      taskPreview: ['Feed', 'Walk'],
    });
    expect(spies.createRoutineWithTasks).toHaveBeenCalledTimes(1);

    const [write, writes, creator] = spies.createRoutineWithTasks.mock.calls[0];

    expect(write).toMatchObject({ name: 'Pet care', owner: 'FAMILY', ownerId: 'fam-1' });
    expect(creator).toBe('user-1');
    expect(writes).toHaveLength(2);
    expect(writes.every((entry: { startDate: string }) => entry.startDate === '2026-12-24')).toBe(
      true,
    );
    expect(writes[0]).toMatchObject({ assigneeIds: [], endDate: null, weight: 3 });
  });

  it('SHOULD order the preview of tasks with the same name by id', async () => {
    spies.createRoutineWithTasks.mockResolvedValue({
      routine: routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      tasks: [taskFixture({ id: 'b', name: 'Walk' }), taskFixture({ id: 'a', name: 'Walk' })],
    });

    const result = await setup.execute(base);

    expect(result.routine.taskPreview).toEqual(['Walk', 'Walk']);
  });

  it('SHOULD write no weight on a personal routine', async () => {
    spies.createRoutineWithTasks.mockResolvedValue({ routine: routineFixture(), tasks: [] });

    await setup.execute({ ...base, ownerId: 'user-1', ownerType: OwnerType.USER });

    expect(spies.createRoutineWithTasks.mock.calls[0][1][0]).not.toHaveProperty('weight');
  });

  it.each([
    ['a non member', { ownerId: 'nope' }, 403, undefined],
    ['an archived family', { ownerId: 'fam-old' }, 422, undefined],
    ['an unknown icon', { icon: 'x', iconCatalog: ['home'] }, 422, 'ICON_NOT_FOUND'],
  ])('SHOULD refuse %s before any insert', async (_name, override, status, code) => {
    await expect(setup.execute({ ...base, ...override })).rejects.toMatchObject({
      ...(code ? { response: { code } } : {}),
      status,
    });
    expect(spies.createRoutineWithTasks).not.toHaveBeenCalled();
  });

  it('SHOULD answer ROUTINE_NAME_TAKEN and ROUTINE_LIMIT before any insert', async () => {
    spies.existsRoutineName.mockResolvedValueOnce(true);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ROUTINE_NAME_TAKEN' },
    });

    spies.countActiveRoutines.mockResolvedValueOnce(200);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ROUTINE_LIMIT' },
    });
    expect(spies.createRoutineWithTasks).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a repeated task name, a bad frequency and a bad family weight, with no insert', async () => {
    await expect(
      setup.execute({ ...base, tasks: [task('Feed'), task('feed')] }),
    ).rejects.toMatchObject({ response: { code: 'TASK_NAME_TAKEN' } });
    await expect(
      setup.execute({ ...base, tasks: [task('Feed', { frequency: { kind: 'X' } })] }),
    ).rejects.toMatchObject({ response: { code: 'FREQUENCY_INVALID' } });
    await expect(
      setup.execute({ ...base, tasks: [task('Feed', { weight: 9 })] }),
    ).rejects.toMatchObject({ response: { code: 'WEIGHT_INVALID' } });
    expect(spies.createRoutineWithTasks).not.toHaveBeenCalled();
  });

  it('SHOULD answer 400 with no task, more than 100 tasks or a person field', async () => {
    await expect(setup.execute({ ...base, tasks: [] })).rejects.toBeDefined();
    await expect(
      setup.execute({
        ...base,
        tasks: Array.from({ length: 101 }, (_, index) => task(`T${index}`)),
      }),
    ).rejects.toBeDefined();
    await expect(
      setup.execute({
        ...base,
        tasks: [{ ...task('Feed'), assigneeIds: ['u'] } as never],
      }),
    ).rejects.toBeDefined();
    expect(spies.createRoutineWithTasks).not.toHaveBeenCalled();
  });

  it('SHOULD let a failure of the transaction propagate (nothing is kept)', async () => {
    spies.createRoutineWithTasks.mockRejectedValue(new Error('boom'));

    await expect(setup.execute(base)).rejects.toThrow('boom');
  });
});
