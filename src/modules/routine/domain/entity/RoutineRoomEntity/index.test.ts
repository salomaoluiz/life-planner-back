import { toRoomRef } from '@routine/domain/entity/RoutineRoomEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

describe('toRoomRef', () => {
  it('SHOULD keep only the fields the reads carry', () => {
    const room = {
      color: '#C2410C',
      createdAt: new Date('2026-12-24T10:00:00.000Z'),
      icon: 'home',
      id: 'room-1',
      name: 'Kitchen',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      position: 2,
      updatedAt: new Date('2026-12-24T10:00:00.000Z'),
    };
    const ref = toRoomRef(room);

    expect(ref).toEqual({
      color: '#C2410C',
      icon: 'home',
      id: 'room-1',
      name: 'Kitchen',
      position: 2,
    });
  });
});
