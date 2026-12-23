import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners,
  name: ' House ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  userId: 'user-1',
};

describe('CreateRoutineUseCase', () => {
  it('SHOULD create with the default color AND icon', async () => {
    spies.createRoutine.mockResolvedValue(routineFixture());

    await expect(setup.execute(base)).resolves.toMatchObject({
      readOnly: false,
      taskCount: 0,
      taskPreview: [],
    });
    expect(spies.createRoutine).toHaveBeenCalledWith(
      {
        color: '#4F5BD5',
        description: null,
        icon: 'clock-outline',
        name: 'House',
        owner: 'USER',
        ownerId: 'user-1',
      },
      'user-1',
    );
  });

  it('SHOULD create a family routine with a catalog icon AND color', async () => {
    spies.createRoutine.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await setup.execute({
      ...base,
      color: '#0e6b4f',
      icon: 'home',
      iconCatalog: ['home'],
      ownerId: 'fam-1',
      ownerType: OwnerType.FAMILY,
    });

    expect(spies.createRoutine).toHaveBeenCalledWith(
      expect.objectContaining({
        color: '#0E6B4F',
        icon: 'home',
        owner: 'FAMILY',
        ownerId: 'fam-1',
      }),
      'user-1',
    );
  });

  it('SHOULD answer 403 for an owner the caller is not part of', async () => {
    await expect(
      setup.execute({ ...base, ownerId: 'fam-9', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    await expect(
      setup.execute({ ...base, ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD answer ICON_NOT_FOUND for an icon outside the catalog', async () => {
    await expect(
      setup.execute({ ...base, icon: 'nope', iconCatalog: ['home'] }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ICON_NOT_FOUND' }) });
  });

  it('SHOULD answer ROUTINE_NAME_TAKEN', async () => {
    spies.existsRoutineName.mockResolvedValue(true);

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_NAME_TAKEN' }),
    });
  });

  it('SHOULD answer ROUTINE_LIMIT at 200 routines AND accept 199', async () => {
    spies.createRoutine.mockResolvedValue(routineFixture());
    spies.countActiveRoutines.mockResolvedValueOnce(199);
    await expect(setup.execute(base)).resolves.toBeDefined();

    spies.countActiveRoutines.mockResolvedValueOnce(200);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_LIMIT' }),
    });
  });

  it('SHOULD turn a race on the unique index into ROUTINE_NAME_TAKEN (422)', async () => {
    const { RoutineError } = await import('@routine/domain/error/RoutineError');

    spies.createRoutine.mockRejectedValue(new RoutineError('ROUTINE_NAME_TAKEN' as never));

    await expect(setup.execute(base)).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD answer 400 for a name that is too long', async () => {
    await expect(setup.execute({ ...base, name: 'a'.repeat(61) })).rejects.toMatchObject({
      status: 400,
    });
  });
});
