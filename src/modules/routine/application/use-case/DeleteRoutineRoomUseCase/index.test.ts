import { roomFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('DeleteRoutineRoomUseCase', () => {
  it('SHOULD delete a room of a readable owner', async () => {
    spies.findById.mockResolvedValue(roomFixture());

    await expect(setup.execute({ accessibleOwners, roomId: 'room-1' })).resolves.toBeUndefined();
    expect(spies.delete).toHaveBeenCalledWith('room-1');
  });

  it('SHOULD answer 404 for a missing room or one of another owner', async () => {
    await expect(setup.execute({ accessibleOwners, roomId: 'x' })).rejects.toMatchObject({
      status: 404,
    });

    spies.findById.mockResolvedValue(roomFixture({ ownerId: 'other' }));
    await expect(setup.execute({ accessibleOwners, roomId: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findById.mockResolvedValue(roomFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }));

    await expect(setup.execute({ accessibleOwners, roomId: 'x' })).rejects.toMatchObject({
      status: 422,
    });
    expect(spies.delete).not.toHaveBeenCalled();
  });
});
