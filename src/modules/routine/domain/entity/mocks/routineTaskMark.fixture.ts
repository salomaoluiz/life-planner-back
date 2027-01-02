import { DayTask } from '@routine/domain/entity/DayTask';
import { taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { IRoutineMarkRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function dayTaskFixture(overrides: Partial<DayTask> = {}): DayTask {
  return {
    ...taskFixture(),
    room: null,
    routine: {
      archived: false,
      color: '#4F5BD5',
      icon: 'clock-outline',
      id: 'routine-1',
      name: 'House',
      ownerId: 'user-1',
      ownerType: OwnerType.USER,
    },
    ...overrides,
  };
}
export function markFixture(overrides: Partial<RoutineTaskMarkEntity> = {}): RoutineTaskMarkEntity {
  return {
    doneById: 'user-1',
    doneOn: '2026-12-21',
    dueDate: '2026-12-21',
    expenseRowId: null,
    id: 'mark-1',
    markedAt: new Date('2026-12-21T12:00:00.000Z'),
    markedById: 'user-1',
    note: null,
    points: null,
    skipReason: null,
    skipReasonKey: null,
    status: RoutineMarkStatus.DONE,
    stockGestureId: null,
    taskId: 'task-1',
    turnUserId: null,
    weight: null,
    ...overrides,
  };
}
export function routineMarkRepositorySpies(): Record<keyof IRoutineMarkRepository, jest.Mock> {
  return {
    countByRoutine: jest.fn().mockResolvedValue(0),
    countByTasks: jest.fn().mockResolvedValue(new Map()),
    findDayTasks: jest.fn().mockResolvedValue([]),
    findFamilyTasks: jest.fn().mockResolvedValue([]),
    findMaintenanceMarks: jest
      .fn()
      .mockResolvedValue({ lastDone: new Map(), latest: new Map(), window: [] }),
    findMarks: jest.fn().mockResolvedValue([]),
    findMarkSummaries: jest.fn().mockResolvedValue([]),
    findReportMarks: jest.fn().mockResolvedValue([]),
    findTaskForMark: jest.fn(),
    findTaskMarks: jest.fn().mockResolvedValue([]),
    findTimedTasks: jest.fn().mockResolvedValue([]),
    findWeekTasks: jest.fn().mockResolvedValue([]),
    sumDoneWeights: jest.fn().mockResolvedValue([]),
    withTaskLock: jest.fn(),
  };
}
