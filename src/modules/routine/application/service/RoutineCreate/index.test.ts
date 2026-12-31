import { routineRepositorySpies } from '@routine/domain/entity/mocks/routine.fixture';
import { IRoutineRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { prepareRoutineCreate } from './index';

const base = {
  accessibleOwners: [
    { owner: OwnerType.USER, ownerId: 'user-1' },
    { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
  ],
  name: 'House',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  userId: 'user-1',
};

describe('prepareRoutineCreate', () => {
  it('SHOULD return the write with the defaults', async () => {
    const spies = routineRepositorySpies();

    await expect(
      prepareRoutineCreate({ ...base, routines: spies as unknown as IRoutineRepository }),
    ).resolves.toEqual({
      color: '#4F5BD5',
      description: null,
      icon: 'clock-outline',
      name: 'House',
      owner: 'USER',
      ownerId: 'user-1',
    });
  });

  it('SHOULD keep a sent color, description and catalog icon', async () => {
    const spies = routineRepositorySpies();

    await expect(
      prepareRoutineCreate({
        ...base,
        color: '#0E6B4F',
        description: 'd',
        icon: 'home',
        iconCatalog: ['home'],
        routines: spies as unknown as IRoutineRepository,
      }),
    ).resolves.toMatchObject({ color: '#0E6B4F', description: 'd', icon: 'home' });
  });

  it.each([
    ['a non member', { ownerId: 'other' }, 403],
    ['an archived family', { ownerId: 'fam-old', ownerType: OwnerType.FAMILY }, 422],
    ['an unknown icon', { icon: 'nope', iconCatalog: ['home'] }, 422],
  ])('SHOULD refuse %s before reading anything else', async (_name, override, status) => {
    const spies = routineRepositorySpies();

    await expect(
      prepareRoutineCreate({
        ...base,
        ...override,
        routines: spies as unknown as IRoutineRepository,
      }),
    ).rejects.toMatchObject({ status });
    expect(spies.existsRoutineName).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a taken name and the 200 routines limit', async () => {
    const spies = routineRepositorySpies();
    const routines = spies as unknown as IRoutineRepository;

    spies.existsRoutineName.mockResolvedValueOnce(true);
    await expect(prepareRoutineCreate({ ...base, routines })).rejects.toMatchObject({
      response: { code: 'ROUTINE_NAME_TAKEN' },
    });

    spies.countActiveRoutines.mockResolvedValueOnce(200);
    await expect(prepareRoutineCreate({ ...base, routines })).rejects.toMatchObject({
      response: { code: 'ROUTINE_LIMIT' },
    });
  });
});
