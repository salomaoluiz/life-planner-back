import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-archived' },
];
const tasks = [
  { archived: false, id: 'task-1', name: 'Vet' },
  { archived: true, id: 'task-old', name: 'Old' },
];

function found(routine = routineFixture()) {
  spies.findRoutineWithTasks.mockResolvedValue({ routine, tasks });
}

describe('AssertRoutineLinkableUseCase', () => {
  it('SHOULD answer 404 WHEN the routine does not exist', async () => {
    spies.findRoutineWithTasks.mockResolvedValue(null);

    await expect(
      setup.execute({ accessibleOwners, id: 'routine-1', write: false }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD answer 404 WHEN the owner of the routine is not readable', async () => {
    found(routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-other' }));

    await expect(
      setup.execute({ accessibleOwners, id: 'routine-1', write: false }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD return the routine and its tasks WHEN it is readable, with ONE read', async () => {
    found();

    const result = await setup.execute({ accessibleOwners, id: 'routine-1', write: true });

    expect(result).toEqual({
      routine: {
        archived: false,
        id: 'routine-1',
        name: 'House',
        ownerId: 'user-1',
        ownerType: OwnerType.USER,
      },
      taskId: null,
      tasks,
    });
    expect(spies.findRoutineWithTasks).toHaveBeenCalledTimes(1);
    expect(spies.findRoutineById).not.toHaveBeenCalled();
    expect(spies.findTasksByRoutine).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a write WHEN the routine is archived AND accept a read of the same routine', async () => {
    found(routineFixture({ archivedAt: new Date('2026-12-01T00:00:00.000Z') }));

    await expect(
      setup.execute({ accessibleOwners, id: 'routine-1', write: true }),
    ).rejects.toMatchObject({
      response: { code: RoutineErrorCode.ROUTINE_ARCHIVED, statusCode: 422 },
    });

    const read = await setup.execute({ accessibleOwners, id: 'routine-1', write: false });

    expect(read.routine.archived).toBe(true);
  });

  it('SHOULD refuse a write WHEN the family is archived (422)', async () => {
    found(routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-archived' }));

    await expect(
      setup.execute({ accessibleOwners, id: 'routine-1', write: true }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      setup.execute({ accessibleOwners, id: 'routine-1', write: false }),
    ).resolves.toBeDefined();
  });

  it('SHOULD accept an active task of the routine AND return its id', async () => {
    found();

    const result = await setup.execute({
      accessibleOwners,
      id: 'routine-1',
      taskId: 'task-1',
      write: true,
    });

    expect(result.taskId).toBe('task-1');
  });

  it.each(['task-other-routine', 'task-old'])(
    'SHOULD refuse TASK_NOT_IN_ROUTINE WHEN the task is %s',
    async (taskId) => {
      found();

      await expect(
        setup.execute({ accessibleOwners, id: 'routine-1', taskId, write: true }),
      ).rejects.toMatchObject({
        response: { code: RoutineErrorCode.TASK_NOT_IN_ROUTINE, statusCode: 422 },
      });
    },
  );
});
