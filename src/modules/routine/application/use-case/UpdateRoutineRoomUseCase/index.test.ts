import { roomFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('UpdateRoutineRoomUseCase', () => {
  it('SHOULD update the fields AND return the task count', async () => {
    spies.findById.mockResolvedValue(roomFixture());
    spies.update.mockResolvedValue(roomFixture({ name: 'Cook' }));
    spies.countTasksUsing.mockResolvedValue(3);

    const result = await setup.execute({ accessibleOwners, name: 'Cook', roomId: 'room-1' });

    expect(spies.existsName).toHaveBeenCalledWith(OwnerType.USER, 'user-1', 'Cook', 'room-1');
    expect(result).toMatchObject({ name: 'Cook', taskCount: 3 });
  });

  it('SHOULD refuse a name another room has', async () => {
    spies.findById.mockResolvedValue(roomFixture());
    spies.existsName.mockResolvedValue(true);

    await expect(
      setup.execute({ accessibleOwners, name: 'Sala', roomId: 'room-1' }),
    ).rejects.toMatchObject({ response: { code: 'ROOM_NAME_TAKEN' }, status: 409 });
  });

  it('SHOULD refuse an unknown icon', async () => {
    spies.findById.mockResolvedValue(roomFixture());

    await expect(
      setup.execute({ accessibleOwners, icon: 'x', iconCatalog: ['home'], roomId: 'room-1' }),
    ).rejects.toMatchObject({ response: { code: 'ICON_NOT_FOUND' } });
  });

  it('SHOULD answer 404 for a missing room or one of another owner', async () => {
    await expect(
      setup.execute({ accessibleOwners, name: 'x', roomId: 'room-1' }),
    ).rejects.toMatchObject({ status: 404 });

    spies.findById.mockResolvedValue(roomFixture({ ownerId: 'other' }));
    await expect(
      setup.execute({ accessibleOwners, name: 'x', roomId: 'room-1' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD answer 422 on an archived family', async () => {
    spies.findById.mockResolvedValue(roomFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }));

    await expect(
      setup.execute({ accessibleOwners, name: 'x', roomId: 'room-1' }),
    ).rejects.toMatchObject({ status: 422 });
    expect(spies.update).not.toHaveBeenCalled();
  });
});
