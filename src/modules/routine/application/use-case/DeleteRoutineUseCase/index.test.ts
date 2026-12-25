import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('DeleteRoutineUseCase', () => {
  it('SHOULD delete a readable routine AND return the tasks that went with it', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.deleteRoutine.mockResolvedValue(3);

    await expect(setup.execute({ accessibleOwners, id: 'routine-1' })).resolves.toEqual({
      deleted: 3,
      taskIds: [],
    });
    expect(spies.deleteRoutine).toHaveBeenCalledWith('routine-1');
  });

  it('SHOULD also delete an archived routine', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));
    spies.deleteRoutine.mockResolvedValue(0);

    await expect(setup.execute({ accessibleOwners, id: 'routine-1' })).resolves.toEqual({
      deleted: 0,
      taskIds: [],
    });
  });

  it('SHOULD answer 404 for a missing or unreadable routine', async () => {
    spies.findRoutineById.mockResolvedValue(null);
    await expect(setup.execute({ accessibleOwners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    spies.findRoutineById.mockResolvedValue(routineFixture({ ownerId: 'other' }));
    await expect(setup.execute({ accessibleOwners, id: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );

    await expect(setup.execute({ accessibleOwners, id: 'x' })).rejects.toMatchObject({
      status: 422,
    });
    expect(spies.deleteRoutine).not.toHaveBeenCalled();
  });

  it('SHOULD list the tasks that had stock links so their demand is cleared', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({
        id: 'with',
        stockLinks: [{ itemId: 'i1', position: 0, quantity: 1, unit: 'unit' }],
      }),
      taskFixture({ id: 'without' }),
    ]);
    spies.deleteRoutine.mockResolvedValue(2);

    await expect(setup.execute({ accessibleOwners, id: 'routine-1' })).resolves.toEqual({
      deleted: 2,
      taskIds: ['with'],
    });
  });
});
