import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import { IRoutineRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function routineFixture(overrides: Partial<RoutineEntity> = {}): RoutineEntity {
  return {
    archivedAt: null,
    color: '#4F5BD5',
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    creatorId: 'user-1',
    description: null,
    icon: 'clock-outline',
    id: 'routine-1',
    name: 'House',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    updatedAt: new Date('2026-12-21T10:00:00.000Z'),
    ...overrides,
  };
}
export function routineRepositorySpies(): Record<keyof IRoutineRepository, jest.Mock> {
  return {
    countActiveRoutines: jest.fn().mockResolvedValue(0),
    countActiveTasks: jest.fn().mockResolvedValue(0),
    countByOwners: jest.fn(),
    createRoutine: jest.fn(),
    createTask: jest.fn(),
    deleteAssigneesByMember: jest.fn(),
    deleteByOwner: jest.fn(),
    deleteRoutine: jest.fn(),
    deleteTask: jest.fn(),
    existsRoutineName: jest.fn().mockResolvedValue(false),
    existsTaskName: jest.fn().mockResolvedValue(false),
    findArchivedTasks: jest.fn().mockResolvedValue([]),
    findRoutineById: jest.fn(),
    findSummary: jest.fn().mockResolvedValue({ assigneeIds: [], taskCount: 0, taskPreview: [] }),
    findTaskById: jest.fn(),
    findTasksByRoutine: jest.fn().mockResolvedValue([]),
    listPage: jest.fn(),
    moveRoutine: jest.fn(),
    updateRoutine: jest.fn(),
    updateTask: jest.fn(),
  };
}
export function taskFixture(overrides: Partial<RoutineTaskEntity> = {}): RoutineTaskEntity {
  return {
    archivedAt: null,
    assigneeIds: [],
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    creatorId: 'user-1',
    endDate: null,
    frequency: {
      interval: 1,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [1, 3, 5],
    },
    id: 'task-1',
    name: 'Take out the trash',
    notes: null,
    routineId: 'routine-1',
    startDate: '2026-12-21',
    time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
    updatedAt: new Date('2026-12-21T10:00:00.000Z'),
    ...overrides,
  };
}
