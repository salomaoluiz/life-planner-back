import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('DeleteRoutineTaskUseCase', () => {
  it('SHOULD delete the task of a readable routine', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture());
    spies.findRoutineById.mockResolvedValue(routineFixture());

    await expect(setup.execute({ accessibleOwners, taskId: 'task-1' })).resolves.toEqual({
      taskIds: [],
    });
    expect(spies.deleteTask).toHaveBeenCalledWith('task-1');
  });

  it('SHOULD list the task when it had stock links so its demand is cleared (spec 186)', async () => {
    spies.findTaskById.mockResolvedValue(
      taskFixture({ stockLinks: [{ itemId: 'i1', position: 0, quantity: 1, unit: 'unit' }] }),
    );
    spies.findRoutineById.mockResolvedValue(routineFixture());

    await expect(setup.execute({ accessibleOwners, taskId: 'task-1' })).resolves.toEqual({
      taskIds: ['task-1'],
    });
  });

  it('SHOULD answer 404 for a missing task AND for a routine of someone else', async () => {
    spies.findTaskById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners, taskId: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    spies.findTaskById.mockResolvedValue(taskFixture());
    spies.findRoutineById.mockResolvedValue(routineFixture({ ownerId: 'other' }));
    await expect(setup.execute({ accessibleOwners, taskId: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture());
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );

    await expect(setup.execute({ accessibleOwners, taskId: 'x' })).rejects.toMatchObject({
      status: 422,
    });
    expect(spies.deleteTask).not.toHaveBeenCalled();
  });
});
