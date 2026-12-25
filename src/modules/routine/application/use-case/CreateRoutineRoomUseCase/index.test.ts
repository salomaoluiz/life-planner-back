import { roomFixture, roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = {
  accessibleOwners,
  color: '#0e7490',
  icon: 'home',
  iconCatalog: ['home'],
  name: 'Office',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  userId: 'user-1',
};

describe('CreateRoutineRoomUseCase', () => {
  it('SHOULD create the room last in the order', async () => {
    spies.list.mockResolvedValue([
      roomViewFixture({ id: 'a', position: 0 }),
      roomViewFixture({ id: 'b', position: 4 }),
    ]);
    spies.create.mockResolvedValue(roomFixture({ id: 'new', name: 'Office', position: 5 }));

    const result = await setup.execute(base);

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({ color: '#0E7490', name: 'Office', position: 5 }),
    );
    expect(result).toMatchObject({ id: 'new', taskCount: 0 });
  });

  it('SHOULD seed first AND count the seeded rooms for the position', async () => {
    const seeded = Array.from({ length: 7 }, (_, index) =>
      roomViewFixture({ id: `room-${index}`, position: index }),
    );

    spies.findSeed.mockResolvedValue(null);
    spies.seed.mockResolvedValue(seeded);
    spies.create.mockResolvedValue(roomFixture());

    await setup.execute(base);

    expect(spies.seed).toHaveBeenCalledTimes(1);
    expect(spies.create).toHaveBeenCalledWith(expect.objectContaining({ position: 7 }));
  });

  it('SHOULD refuse a duplicate name (Cozinha vs cozinha) with ROOM_NAME_TAKEN (409)', async () => {
    spies.existsName.mockResolvedValue(true);

    await expect(setup.execute({ ...base, name: 'cozinha' })).rejects.toMatchObject({
      response: { code: 'ROOM_NAME_TAKEN' },
      status: 409,
    });
    expect(spies.create).not.toHaveBeenCalled();
  });

  it('SHOULD accept the 50th room AND refuse the 51st with ROOM_LIMIT', async () => {
    spies.create.mockResolvedValue(roomFixture());
    spies.list.mockResolvedValue(
      Array.from({ length: 49 }, (_, index) =>
        roomViewFixture({ id: `r${index}`, position: index }),
      ),
    );
    await expect(setup.execute(base)).resolves.toBeDefined();

    spies.list.mockResolvedValue(
      Array.from({ length: 50 }, (_, index) =>
        roomViewFixture({ id: `r${index}`, position: index }),
      ),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ROOM_LIMIT', details: { limit: '50' } },
      status: 422,
    });
  });

  it('SHOULD refuse an icon that is not in the catalog', async () => {
    await expect(setup.execute({ ...base, icon: 'unknown' })).rejects.toMatchObject({
      response: { code: 'ICON_NOT_FOUND' },
      status: 422,
    });
  });

  it('SHOULD answer 403 for another owner AND 422 for an archived family', async () => {
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      setup.execute({ ...base, ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
    expect(spies.create).not.toHaveBeenCalled();
  });
});
