import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';
import { IRoutineSwapRepository, SwapTx } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function overrideFixture(overrides: Partial<RoutineTurnOverride> = {}): RoutineTurnOverride {
  return {
    changedAt: new Date('2026-12-23T12:00:00.000Z'),
    changedById: 'user-1',
    dueDate: '2026-12-25',
    previousUserId: 'user-1',
    reason: null,
    requestId: null,
    source: RoutineTurnOverrideSource.DIRECT,
    taskId: 'task-1',
    userId: 'user-2',
    ...overrides,
  };
}
export function routineSwapRepositorySpies(): Record<keyof IRoutineSwapRepository, jest.Mock> {
  return {
    cancelOpenForMember: jest.fn().mockResolvedValue(0),
    cancelOpenForRoutine: jest.fn().mockResolvedValue(0),
    cancelOpenForTask: jest.fn().mockResolvedValue(0),
    deleteDismissalsByUser: jest.fn().mockResolvedValue(0),
    deleteOverridesByUser: jest.fn().mockResolvedValue(0),
    deleteOverridesOutsideSchedule: jest.fn().mockResolvedValue(0),
    deleteResolvedBefore: jest.fn().mockResolvedValue(0),
    expireDueForFamilies: jest.fn().mockResolvedValue(0),
    findOpenIds: jest.fn().mockResolvedValue([]),
    findOverridesBetween: jest.fn().mockResolvedValue([]),
    findOverridesForTask: jest.fn().mockResolvedValue([]),
    findRequest: jest.fn().mockResolvedValue(null),
    findRequestsForFamilies: jest
      .fn()
      .mockResolvedValue({ dismissed: new Map<string, string[]>(), requests: [] }),
    findTaskRefs: jest.fn().mockResolvedValue(new Map()),
    withTasksLock: jest.fn(),
  };
}
export function swapRequestFixture(
  overrides: Partial<RoutineSwapRequestEntity> = {},
): RoutineSwapRequestEntity {
  return {
    createdAt: new Date('2026-12-23T12:00:00.000Z'),
    dueDate: '2026-12-25',
    expiresAt: new Date('2026-12-25T23:00:00.000Z'),
    familyId: 'fam-1',
    id: 'request-1',
    kind: RoutineSwapKind.PASS,
    message: null,
    requesterId: 'user-1',
    resolution: null,
    resolvedAt: null,
    resolvedById: null,
    status: RoutineSwapStatus.OPEN,
    swapDueDate: null,
    swapTaskId: null,
    targetUserId: 'user-2',
    taskId: 'task-1',
    updatedAt: new Date('2026-12-23T12:00:00.000Z'),
    ...overrides,
  };
}
// The calls of one task-lock unit; every read answers "nothing there" until a test says otherwise.
export function swapTxSpies(): Record<keyof SwapTx, jest.Mock> {
  return {
    addDismissal: jest.fn().mockResolvedValue(undefined),
    deleteOverride: jest.fn().mockResolvedValue(undefined),
    dismissals: jest.fn().mockResolvedValue([]),
    expireDue: jest.fn().mockResolvedValue(0),
    findOverride: jest.fn().mockResolvedValue(null),
    findRequest: jest.fn().mockResolvedValue(null),
    insertRequest: jest.fn(),
    markState: jest.fn().mockResolvedValue(null),
    openRequestsOn: jest.fn().mockResolvedValue([]),
    resolveRequest: jest.fn(),
    upsertOverride: jest.fn(),
  };
}

// Wednesday 2026-12-23, 10:00: the clock of the swap use case tests.
export const SWAP_CLOCK = { minutes: 600, today: '2026-12-23' };
export const SWAP_NOW = new Date('2026-12-23T13:00:00.000Z');
export const SWAP_ACCESS = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
export function familyRoutineFixture(overrides: Partial<RoutineEntity> = {}): RoutineEntity {
  return routineFixture({
    id: 'routine-1',
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    ...overrides,
  });
}
// A daily task with one assignee (due every day from 2026-12-01).
export function dailyTaskFixture(
  id: string,
  assigneeId: string,
  overrides: Partial<RoutineTaskEntity> = {},
): RoutineTaskEntity {
  return taskFixture({
    assigneeIds: [assigneeId],
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    id,
    name: id,
    startDate: '2026-12-01',
    ...overrides,
  });
}
// A daily rotation task over `memberIds` by occurrence, anchored on 2026-12-21 at the first member.
export function rotationTaskFixture(id: string, memberIds: string[]): RoutineTaskEntity {
  return dailyTaskFixture(id, memberIds[0], {
    assigneeIds: [],
    assignmentMode: RoutineAssignmentMode.ROTATION,
    rotation: {
      anchorDate: '2026-12-21',
      anchorPosition: 0,
      memberIds,
      unit: RoutineRotationUnit.OCCURRENCE,
    },
  });
}
