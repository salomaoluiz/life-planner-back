import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineStockMode,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { IRoutineRepository, IRoutineStockRepository } from '@routine/domain/repository';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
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
    createRoutineWithTasks: jest.fn(),
    createTask: jest.fn(),
    createTasksLocked: jest.fn(),
    deleteAssigneesByMember: jest.fn(),
    deleteByOwner: jest.fn(),
    deleteRoutine: jest.fn(),
    deleteTask: jest.fn(),
    existsRoutineName: jest.fn().mockResolvedValue(false),
    existsTaskName: jest.fn().mockResolvedValue(false),
    findArchivedTasks: jest.fn().mockResolvedValue([]),
    findLookups: jest.fn().mockResolvedValue({ routines: [], tasks: [] }),
    findRoutineById: jest.fn(),
    findRoutineWithTasks: jest.fn(),
    findSummary: jest.fn().mockResolvedValue({ assigneeIds: [], taskCount: 0, taskPreview: [] }),
    findTaskById: jest.fn(),
    findTasksByRoutine: jest.fn().mockResolvedValue([]),
    listPage: jest.fn(),
    moveRoutine: jest.fn(),
    reanchorRotationsOfMember: jest.fn().mockResolvedValue(0),
    updateRoutine: jest.fn(),
    updateTask: jest.fn(),
  };
}
export function routineStockRepositorySpies(): Record<keyof IRoutineStockRepository, jest.Mock> {
  return {
    countByItems: jest.fn().mockResolvedValue(new Map()),
    deleteLinks: jest.fn(),
    deleteLinksByItemAndOwnerMismatch: jest.fn().mockResolvedValue([]),
    findDemandTasks: jest.fn().mockResolvedValue([]),
    findLinksByItems: jest.fn().mockResolvedValue([]),
    findMarkLabels: jest.fn().mockResolvedValue([]),
    findTaskLinks: jest.fn().mockResolvedValue([]),
    moveLinks: jest.fn(),
    replaceLinks: jest.fn(),
  };
}
export function taskFixture(overrides: Partial<RoutineTaskEntity> = {}): RoutineTaskEntity {
  return {
    archivedAt: null,
    assigneeIds: [],
    assignmentMode: RoutineAssignmentMode.ASSIGNEES,
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    creatorId: 'user-1',
    endDate: null,
    frequency: {
      interval: 1,
      kind: RoutineFrequencyKind.INTERVAL,
      unit: RecurrenceUnit.WEEK,
      weekdays: [1, 3, 5],
    },
    goal: null,
    id: 'task-1',
    lastDoneBefore: null,
    maintenance: null,
    name: 'Take out the trash',
    notes: null,
    roomId: null,
    rotation: null,
    routineId: 'routine-1',
    scheduleChangedOn: null,
    scheduleMode: RoutineScheduleMode.CALENDAR,
    startDate: '2026-12-21',
    stockLinks: [],
    stockMode: RoutineStockMode.AUTO,
    time: { kind: RoutineTimeKind.EXACT, time: '20:00' },
    updatedAt: new Date('2026-12-21T10:00:00.000Z'),
    weight: 2,
    ...overrides,
  };
}

// Spec 175: a rotation by occurrence anchored on Monday 2026-12-21 at the first member.
export function rotationOf(memberIds: string[]): RoutineRotation {
  return {
    anchorDate: '2026-12-21',
    anchorPosition: 0,
    memberIds,
    unit: RoutineRotationUnit.OCCURRENCE,
  };
}
