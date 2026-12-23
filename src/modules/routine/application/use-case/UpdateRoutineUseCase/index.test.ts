import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = { accessibleOwners, id: 'routine-1', userId: 'user-1' };
const summary = { assigneeIds: ['user-1'], taskCount: 2, taskPreview: ['A', 'B'] };

beforeEach(() => {
  spies.findRoutineById.mockResolvedValue(routineFixture());
  spies.findSummary.mockResolvedValue(summary);
  spies.updateRoutine.mockImplementation(async (_id: string, update: object) =>
    routineFixture({ ...update }),
  );
});

describe('UpdateRoutineUseCase', () => {
  it('SHOULD update the fields excluding itself from the name check', async () => {
    await expect(
      setup.execute({ ...base, description: null, name: 'Home' }),
    ).resolves.toMatchObject({
      name: 'Home',
      taskCount: 2,
    });
    expect(spies.existsRoutineName).toHaveBeenCalledWith('USER', 'user-1', 'Home', 'routine-1');
  });

  it('SHOULD skip the name check when the name is not sent', async () => {
    await setup.execute({ ...base, color: '#000000' });

    expect(spies.existsRoutineName).not.toHaveBeenCalled();
  });

  it('SHOULD answer ROUTINE_NAME_TAKEN AND ICON_NOT_FOUND', async () => {
    spies.existsRoutineName.mockResolvedValue(true);
    await expect(setup.execute({ ...base, name: 'Home' })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_NAME_TAKEN' }),
    });
    await expect(setup.execute({ ...base, icon: 'x', iconCatalog: [] })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ICON_NOT_FOUND' }),
    });
  });

  it('SHOULD answer 404 for a routine of someone else', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ ownerId: 'other' }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD archive with the current instant AND be idempotent', async () => {
    await setup.execute({ ...base, archived: true });
    expect(spies.updateRoutine).toHaveBeenCalledWith('routine-1', { archivedAt: expect.any(Date) });

    spies.updateRoutine.mockClear();
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));
    await setup.execute({ ...base, archived: true });
    expect(spies.updateRoutine).not.toHaveBeenCalled();
  });

  it('SHOULD refuse every edit of an archived routine with ROUTINE_ARCHIVED', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_ARCHIVED' }),
    });
    await expect(
      setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ROUTINE_ARCHIVED' }) });
  });

  it('SHOULD reactivate checking the name AND the limit', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));

    await setup.execute({ ...base, archived: false });
    expect(spies.updateRoutine).toHaveBeenCalledWith('routine-1', { archivedAt: null });

    spies.existsRoutineName.mockResolvedValueOnce(true);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_NAME_TAKEN' }),
    });

    spies.countActiveRoutines.mockResolvedValueOnce(200);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_LIMIT' }),
    });
  });

  it('SHOULD move a personal routine to a family in one repository call', async () => {
    spies.moveRoutine.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    ).resolves.toMatchObject({ owner: 'FAMILY', ownerId: 'fam-1' });
    expect(spies.moveRoutine).toHaveBeenCalledWith('routine-1', 'FAMILY', 'fam-1', 'user-1');
  });

  it('SHOULD refuse moving a family routine with ROUTINE_OWNER_CHANGE_NOT_ALLOWED', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({ ...base, ownerId: 'user-1', ownerType: OwnerType.USER }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_OWNER_CHANGE_NOT_ALLOWED' }),
    });
    expect(spies.moveRoutine).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a move to a user target, an unknown family AND an archived family', async () => {
    await expect(
      setup.execute({ ...base, ownerId: 'user-2', ownerType: OwnerType.USER }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ROUTINE_OWNER_CHANGE_NOT_ALLOWED' }),
    });
    await expect(
      setup.execute({ ...base, ownerId: 'fam-9', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup.execute({ ...base, ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD check the name AND the limit in the target of a move', async () => {
    spies.existsRoutineName.mockResolvedValueOnce(true);
    await expect(
      setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ROUTINE_NAME_TAKEN' }) });

    spies.countActiveRoutines.mockResolvedValueOnce(200);
    await expect(
      setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ code: 'ROUTINE_LIMIT' }) });
  });

  it('SHOULD refuse a write on an archived family', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD answer 400 for a body that mixes shapes', async () => {
    await expect(setup.execute({ ...base, archived: true, name: 'x' })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('SHOULD cancel the OPEN swap requests of a family routine when it is archived, not of a personal one nor on reactivation (spec 177)', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await setup.execute({ ...base, archived: true });

    expect(swaps.cancelOpenForRoutine).toHaveBeenCalledWith('routine-1', 'TASK_EDITED');

    swaps.cancelOpenForRoutine.mockClear();
    spies.findRoutineById.mockResolvedValue(routineFixture());
    await setup.execute({ ...base, archived: true });

    spies.findRoutineById.mockResolvedValue(
      routineFixture({ archivedAt: new Date(), owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await setup.execute({ ...base, archived: false });

    expect(swaps.cancelOpenForRoutine).not.toHaveBeenCalled();
  });
});
