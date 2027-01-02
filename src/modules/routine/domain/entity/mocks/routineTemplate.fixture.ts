import {
  RoutineTemplateEntity,
  RoutineTemplateTaskEntity,
} from '@routine/domain/entity/RoutineTemplateEntity';
import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineScheduleMode,
  RoutineTimeKind,
} from '@routine/domain/enum';
import { IRoutineTemplateRepository } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function routineTemplateFixture(
  overrides: Partial<RoutineTemplateEntity> = {},
): RoutineTemplateEntity {
  return {
    color: '#B45309',
    createdAt: new Date('2026-12-24T10:00:00.000Z'),
    creatorId: 'user-1',
    description: null,
    icon: 'dog',
    id: 'template-1',
    name: 'Pet care',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    updatedAt: new Date('2026-12-24T10:00:00.000Z'),
    ...overrides,
  };
}
export function routineTemplateRepositorySpies(): Record<
  keyof IRoutineTemplateRepository,
  jest.Mock
> {
  return {
    countByOwner: jest.fn().mockResolvedValue(0),
    create: jest.fn(),
    delete: jest.fn(),
    deleteByOwner: jest.fn().mockResolvedValue(0),
    existsName: jest.fn().mockResolvedValue(false),
    findById: jest.fn(),
    findWithTasks: jest.fn(),
    listByOwners: jest.fn().mockResolvedValue([]),
    replaceTasks: jest.fn(),
    update: jest.fn(),
  };
}
export function routineTemplateTaskFixture(
  overrides: Partial<RoutineTemplateTaskEntity> = {},
): RoutineTemplateTaskEntity {
  return {
    frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    goal: null,
    maintenance: null,
    name: 'Feed',
    notes: null,
    position: 0,
    room: null,
    scheduleMode: RoutineScheduleMode.CALENDAR,
    time: { kind: RoutineTimeKind.ANY },
    weight: 2,
    ...overrides,
  };
}
