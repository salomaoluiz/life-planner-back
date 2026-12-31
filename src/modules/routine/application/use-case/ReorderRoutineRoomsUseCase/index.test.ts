import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = { accessibleOwners, ownerId: 'user-1', ownerType: OwnerType.USER };

describe('ReorderRoutineRoomsUseCase', () => {
  it('SHOULD rewrite the order AND return the new list', async () => {
    const rooms = [roomViewFixture({ id: 'a' }), roomViewFixture({ id: 'b', position: 1 })];

    spies.list.mockResolvedValue(rooms);

    await setup.execute({ ...base, ids: ['b', 'a'] });

    expect(spies.reorder).toHaveBeenCalledWith(OwnerType.USER, 'user-1', ['b', 'a']);
  });

  it('SHOULD refuse an order with a missing, repeated or foreign id with ROOM_ORDER_INVALID', async () => {
    spies.list.mockResolvedValue([
      roomViewFixture({ id: 'a' }),
      roomViewFixture({ id: 'b', position: 1 }),
    ]);

    for (const ids of [['a'], ['a', 'a'], ['a', 'z']]) {
      await expect(setup.execute({ ...base, ids })).rejects.toMatchObject({
        response: { code: 'ROOM_ORDER_INVALID' },
        status: 422,
      });
    }

    expect(spies.reorder).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 for another owner AND 422 for an archived family', async () => {
    await expect(setup.execute({ ...base, ids: [], ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      setup.execute({ ...base, ids: [], ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
