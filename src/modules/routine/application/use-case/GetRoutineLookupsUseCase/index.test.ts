import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

describe('GetRoutineLookupsUseCase', () => {
  it('SHOULD make no repository call WHEN there is nothing to look up', async () => {
    await expect(setup.execute({ accessibleOwners, routineIds: [], taskIds: [] })).resolves.toEqual(
      {
        routines: [],
        tasks: [],
      },
    );
    expect(spies.findLookups).not.toHaveBeenCalled();
  });

  it('SHOULD make no repository call WHEN the user can read no owner', async () => {
    await setup.execute({ accessibleOwners: [], routineIds: ['r-1'], taskIds: [] });

    expect(spies.findLookups).not.toHaveBeenCalled();
  });

  it('SHOULD read the routines and tasks ONCE with the readable owners AND deduplicated ids', async () => {
    const read = {
      routines: [{ color: '#4F5BD5', icon: 'home', id: 'r-1', name: 'House' }],
      tasks: [{ id: 't-1', name: 'Vet' }],
    };
    spies.findLookups.mockResolvedValue(read);

    const result = await setup.execute({
      accessibleOwners,
      routineIds: ['r-1', 'r-2', 'r-1'],
      taskIds: ['t-1', 't-1'],
    });

    expect(result).toEqual(read);
    expect(spies.findLookups).toHaveBeenCalledTimes(1);
    expect(spies.findLookups).toHaveBeenCalledWith({
      owners: accessibleOwners,
      routineIds: ['r-1', 'r-2'],
      taskIds: ['t-1'],
    });
  });
});
