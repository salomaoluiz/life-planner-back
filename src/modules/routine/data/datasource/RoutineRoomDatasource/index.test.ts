import { Prisma } from '@db/client';
import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { order, setup, spies } from './index.mocks';

const unique = new Prisma.PrismaClientKnownRequestError('unique', {
  clientVersion: 'test',
  code: 'P2002',
});
const rooms = [
  { color: '#C2410C', icon: 'silverware-fork-knife', name: 'Kitchen' },
  { color: '#0E7490', icon: 'shower', name: 'Bathroom' },
];

describe('RoutineRoomDatasource', () => {
  it('SHOULD list the rooms with the count of ACTIVE tasks of active routines, ordered', async () => {
    const datasource = await setup();

    spies.roomFindMany.mockResolvedValue([{ id: 'room-1' }]);

    await expect(datasource.list(OwnerType.USER, 'u1')).resolves.toEqual([{ id: 'room-1' }]);
    expect(spies.roomFindMany).toHaveBeenCalledTimes(1);
    expect(spies.roomFindMany).toHaveBeenCalledWith({
      include: {
        _count: {
          select: { tasks: { where: { archived_at: null, routine: { archived_at: null } } } },
        },
      },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      where: { owner: 'USER', owner_id: 'u1' },
    });
  });

  describe('seed', () => {
    it('SHOULD insert the seed record BEFORE the rooms and read the list in the same transaction', async () => {
      const datasource = await setup();

      spies.executeRaw.mockResolvedValue(1);
      spies.roomFindMany.mockResolvedValue([{ id: 'room-1' }]);

      await expect(datasource.seed(OwnerType.USER, 'u1', rooms)).resolves.toEqual([
        { id: 'room-1' },
      ]);
      expect(order).toEqual(['executeRaw', 'createMany']);
      expect(spies.executeRaw.mock.calls[0][0].join('?')).toContain('ON CONFLICT DO NOTHING');
      expect(spies.roomCreateMany).toHaveBeenCalledWith({
        data: [
          {
            color: '#C2410C',
            icon: 'silverware-fork-knife',
            name: 'Kitchen',
            owner: 'USER',
            owner_id: 'u1',
            position: 0,
          },
          {
            color: '#0E7490',
            icon: 'shower',
            name: 'Bathroom',
            owner: 'USER',
            owner_id: 'u1',
            position: 1,
          },
        ],
      });
    });

    it('SHOULD only read the rooms when another request seeded first (0 rows inserted)', async () => {
      const datasource = await setup();

      spies.executeRaw.mockResolvedValue(0);
      spies.roomFindMany.mockResolvedValue([{ id: 'room-9' }]);

      await expect(datasource.seed(OwnerType.FAMILY, 'f1', rooms)).resolves.toEqual([
        { id: 'room-9' },
      ]);
      expect(spies.roomCreateMany).not.toHaveBeenCalled();
    });
  });

  it('SHOULD answer ROOM_NAME_TAKEN on a unique violation of create AND update', async () => {
    const datasource = await setup();

    spies.roomCreate.mockRejectedValue(unique);
    spies.roomUpdate.mockRejectedValue(unique);

    await expect(
      datasource.create({ ...rooms[0], owner: OwnerType.USER, ownerId: 'u1', position: 2 }),
    ).rejects.toMatchObject({ code: RoutineErrorCode.ROOM_NAME_TAKEN });
    await expect(datasource.update('room-1', { name: 'Kitchen' })).rejects.toMatchObject({
      code: RoutineErrorCode.ROOM_NAME_TAKEN,
    });
  });

  it('SHOULD create a room at the given position AND rethrow other errors', async () => {
    const datasource = await setup();

    spies.roomCreate.mockResolvedValue({ id: 'room-3' });
    await expect(
      datasource.create({ ...rooms[0], owner: OwnerType.FAMILY, ownerId: 'f1', position: 2 }),
    ).resolves.toEqual({ id: 'room-3' });
    expect(spies.roomCreate).toHaveBeenCalledWith({
      data: {
        color: '#C2410C',
        icon: 'silverware-fork-knife',
        name: 'Kitchen',
        owner: 'FAMILY',
        owner_id: 'f1',
        position: 2,
      },
    });

    spies.roomUpdate.mockRejectedValue(new Error('boom'));
    await expect(datasource.update('room-3', { color: '#000000' })).rejects.toThrow('boom');
  });

  it('SHOULD update only the fields that were sent', async () => {
    const datasource = await setup();

    spies.roomUpdate.mockResolvedValue({ id: 'room-1' });
    await datasource.update('room-1', { icon: 'home' });

    expect(spies.roomUpdate).toHaveBeenCalledWith({
      data: { icon: 'home' },
      where: { id: 'room-1' },
    });
  });

  it('SHOULD reorder with ONE raw statement that holds every id once', async () => {
    const datasource = await setup();

    spies.executeRaw.mockResolvedValue(3);
    await datasource.reorder(OwnerType.USER, 'u1', ['a', 'b', 'c']);

    expect(spies.executeRaw).toHaveBeenCalledTimes(1);

    const statement = spies.executeRaw.mock.calls[0][0];
    const text = statement.join('?');

    expect(text).toContain('FROM (VALUES');
    expect(text).not.toContain('deleteMany');
    expect(spies.executeRaw.mock.calls[0][1].values).toEqual(['a', 0, 'b', 1, 'c', 2]);

    spies.executeRaw.mockClear();
    await datasource.reorder(OwnerType.USER, 'u1', []);
    expect(spies.executeRaw).not.toHaveBeenCalled();
  });

  it('SHOULD delete one room with ONE delete (the foreign key nulls the tasks)', async () => {
    const datasource = await setup();

    await datasource.delete('room-1');

    expect(spies.roomDelete).toHaveBeenCalledWith({ where: { id: 'room-1' } });
  });

  it('SHOULD delete the rooms AND the seed record of an owner', async () => {
    const datasource = await setup();

    spies.roomDeleteMany.mockResolvedValue({ count: 7 });

    await expect(datasource.deleteByOwner(OwnerType.USER, 'u1')).resolves.toBe(7);
    expect(spies.listDeleteMany).toHaveBeenCalledWith({
      where: { owner: 'USER', owner_id: 'u1' },
    });
  });

  it('SHOULD read the seed date, single rooms, the owner rooms AND the counts', async () => {
    const datasource = await setup();
    const at = new Date('2026-12-24T10:00:00.000Z');

    spies.listFindUnique.mockResolvedValueOnce({ seeded_at: at }).mockResolvedValueOnce(null);
    spies.roomFindUnique.mockResolvedValue({ id: 'room-1' });
    spies.roomFindMany.mockResolvedValue([{ id: 'room-1' }]);
    spies.roomCount.mockResolvedValue(4);
    spies.taskCount.mockResolvedValue(2);

    await expect(datasource.findSeed(OwnerType.USER, 'u1')).resolves.toBe(at);
    await expect(datasource.findSeed(OwnerType.USER, 'u2')).resolves.toBeNull();
    expect(spies.listFindUnique).toHaveBeenCalledWith({
      where: { owner_owner_id: { owner: 'USER', owner_id: 'u1' } },
    });
    await expect(datasource.findById('room-1')).resolves.toEqual({ id: 'room-1' });
    await expect(datasource.findByOwner(OwnerType.USER, 'u1')).resolves.toEqual([{ id: 'room-1' }]);
    await expect(datasource.countByOwner(OwnerType.USER, 'u1')).resolves.toBe(4);
    await expect(datasource.countTasksUsing('room-1')).resolves.toBe(2);
    expect(spies.taskCount).toHaveBeenCalledWith({
      where: { archived_at: null, room_id: 'room-1', routine: { archived_at: null } },
    });
  });

  it('SHOULD check a name by the accent- and case-insensitive key, except one id', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValueOnce([{ id: 'room-1' }]).mockResolvedValueOnce([]);

    await expect(datasource.existsName(OwnerType.USER, 'u1', 'Cozinha')).resolves.toBe(true);
    await expect(datasource.existsName(OwnerType.USER, 'u1', 'Cozinha', 'room-1')).resolves.toBe(
      false,
    );
    expect(spies.queryRaw.mock.calls[0][0].join('?')).toContain('immutable_unaccent');
  });
});
