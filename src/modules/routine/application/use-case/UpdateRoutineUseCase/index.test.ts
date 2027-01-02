import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { goalSpies, roomSpies, setup, spies, swaps } from './index.mocks';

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

  describe('rooms on an owner move (spec 185, AC 205)', () => {
    const family = { owner: OwnerType.FAMILY, ownerId: 'fam-1' };
    const move = { ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY };

    beforeEach(() => {
      spies.moveRoutine.mockResolvedValue(routineFixture(family));
      spies.findTasksByRoutine.mockResolvedValue([
        taskFixture({ id: 'a', roomId: 'p-kitchen' }),
        taskFixture({ id: 'b', roomId: 'p-office' }),
        taskFixture({ id: 'c', roomId: 'p-kitchen' }),
        taskFixture({ id: 'd', roomId: null }),
      ]);
      roomSpies.list.mockImplementation(async (owner: OwnerType) =>
        owner === OwnerType.USER
          ? [
              roomViewFixture({ id: 'p-kitchen', name: 'Kitchen' }),
              roomViewFixture({ color: '#123456', icon: 'home', id: 'p-office', name: 'Office' }),
              roomViewFixture({ id: 'p-unused', name: 'Garage' }),
            ]
          : [
              roomViewFixture({
                id: 'f-cozinha',
                name: 'KITCHEN',
                owner,
                ownerId: 'fam-1',
                position: 3,
              }),
            ],
      );
    });

    it('SHOULD reuse the family room by name key AND create the rest, in ONE move call', async () => {
      await expect(setup.execute(move)).resolves.toMatchObject({ roomsCleared: 0 });

      expect(spies.moveRoutine).toHaveBeenCalledTimes(1);
      expect(spies.moveRoutine).toHaveBeenCalledWith('routine-1', 'FAMILY', 'fam-1', 'user-1', [
        { fromRoomId: 'p-kitchen', to: { kind: 'EXISTING', roomId: 'f-cozinha' } },
        {
          fromRoomId: 'p-office',
          to: {
            kind: 'CREATE',
            room: { color: '#123456', icon: 'home', name: 'Office', position: 4 },
          },
        },
      ]);
    });

    it('SHOULD seed the family first AND use the seeded rooms for the match', async () => {
      roomSpies.findSeed.mockResolvedValue(null);
      roomSpies.seed.mockResolvedValue([
        roomViewFixture({
          id: 'f-kitchen',
          name: 'Kitchen',
          owner: OwnerType.FAMILY,
          ownerId: 'fam-1',
        }),
      ]);

      await setup.execute({ ...move, locale: 'en-US' });

      expect(roomSpies.seed).toHaveBeenCalledWith('FAMILY', 'fam-1', expect.any(Array));
      expect(spies.moveRoutine.mock.calls[0][4][0]).toEqual({
        fromRoomId: 'p-kitchen',
        to: { kind: 'EXISTING', roomId: 'f-kitchen' },
      });
    });

    it('SHOULD clear the rooms the family cannot take at 50 rooms AND count them', async () => {
      roomSpies.list.mockImplementation(async (owner: OwnerType) =>
        owner === OwnerType.USER
          ? [
              roomViewFixture({ id: 'p-kitchen', name: 'Kitchen' }),
              roomViewFixture({ id: 'p-office', name: 'Office' }),
            ]
          : Array.from({ length: 50 }, (_, index) =>
              roomViewFixture({ id: `f-${index}`, name: `Room ${index}`, position: index }),
            ),
      );

      await expect(setup.execute(move)).resolves.toMatchObject({ roomsCleared: 2 });
      expect(spies.moveRoutine.mock.calls[0][4]).toEqual([
        { fromRoomId: 'p-kitchen', to: { kind: 'CLEAR' } },
        { fromRoomId: 'p-office', to: { kind: 'CLEAR' } },
      ]);
    });

    it('SHOULD not touch the rooms when no task uses one', async () => {
      spies.findTasksByRoutine.mockResolvedValue([taskFixture({ roomId: null })]);

      await expect(setup.execute(move)).resolves.toMatchObject({ roomsCleared: 0 });
      expect(roomSpies.list).not.toHaveBeenCalled();
      expect(roomSpies.seed).not.toHaveBeenCalled();
    });
  });

  describe('stock links (spec 186)', () => {
    const link = { itemId: 'i1', position: 0, quantity: 1, unit: 'unit' as const };

    it('SHOULD tell the service to relink when a task of the moved routine has links (AC 172)', async () => {
      spies.moveRoutine.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );
      spies.findTasksByRoutine.mockResolvedValue([
        taskFixture({ id: 'with', stockLinks: [link] }),
        taskFixture({ id: 'without' }),
      ]);

      await expect(
        setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
      ).resolves.toMatchObject({ needsStockRelink: true, taskIds: ['with'] });
    });

    it('SHOULD say no relink is needed and list nothing when no task has links', async () => {
      spies.moveRoutine.mockResolvedValue(
        routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      );
      spies.findTasksByRoutine.mockResolvedValue([taskFixture()]);

      const result = await setup.execute({
        ...base,
        ownerId: 'fam-1',
        ownerType: OwnerType.FAMILY,
      });

      expect(result.needsStockRelink).toBe(false);
      expect(result).not.toHaveProperty('taskIds');
    });

    it('SHOULD list the tasks with links when the routine is archived or reactivated', async () => {
      spies.findTasksByRoutine.mockResolvedValue([taskFixture({ id: 'with', stockLinks: [link] })]);
      spies.updateRoutine.mockResolvedValue(routineFixture());

      await expect(setup.execute({ ...base, archived: true })).resolves.toMatchObject({
        taskIds: ['with'],
      });

      spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));
      spies.existsRoutineName.mockResolvedValue(false);

      await expect(setup.execute({ ...base, archived: false })).resolves.toMatchObject({
        taskIds: ['with'],
      });
    });

    it('SHOULD not read the tasks again when the archive state does not change', async () => {
      const result = await setup.execute({ ...base, archived: false });

      expect(spies.findTasksByRoutine).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('taskIds');
    });
  });
});

describe('UpdateRoutineUseCase move with goals (spec 191)', () => {
  it('SHOULD refuse moving a routine with goal tasks and report the count', async () => {
    goalSpies.countGoalTasksByRoutine.mockResolvedValue(1);

    await expect(
      setup.execute({ ...base, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'GOAL_PERSONAL_ONLY',
        details: { reason: 'MOVE', taskCount: 1 },
      }),
    });
    expect(spies.moveRoutine).not.toHaveBeenCalled();
    expect(goalSpies.countGoalTasksByRoutine).toHaveBeenCalledWith('routine-1');
  });
});
