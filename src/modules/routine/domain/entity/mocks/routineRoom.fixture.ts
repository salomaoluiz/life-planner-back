import { RoomView, RoutineRoomEntity } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function roomFixture(overrides: Partial<RoutineRoomEntity> = {}): RoutineRoomEntity {
  return {
    color: '#C2410C',
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    icon: 'silverware-fork-knife',
    id: 'room-1',
    name: 'Kitchen',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    position: 0,
    updatedAt: new Date('2026-12-21T10:00:00.000Z'),
    ...overrides,
  };
}
export function roomViewFixture(overrides: Partial<RoomView> = {}): RoomView {
  return { ...roomFixture(), taskCount: 0, ...overrides };
}
export function routineRoomRepositorySpies(): Record<keyof IRoutineRoomRepository, jest.Mock> {
  return {
    countByOwner: jest.fn().mockResolvedValue(0),
    countTasksUsing: jest.fn().mockResolvedValue(0),
    create: jest.fn(),
    delete: jest.fn(),
    deleteByOwner: jest.fn().mockResolvedValue(0),
    existsName: jest.fn().mockResolvedValue(false),
    findById: jest.fn().mockResolvedValue(null),
    findByNames: jest.fn().mockResolvedValue([]),
    // Seeded by default: a use case test that wants the first read says so.
    findSeed: jest.fn().mockResolvedValue(new Date('2026-12-01T00:00:00.000Z')),
    list: jest.fn().mockResolvedValue([]),
    reorder: jest.fn(),
    seed: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
  };
}
