import {
  RoutineGoalDay,
  RoutineGoalEntry,
  RoutineTaskGoal,
} from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineGoalUnit } from '@routine/domain/enum';
import { IRoutineGoalRepository } from '@routine/domain/repository';

export function goalDayFixture(overrides: Partial<RoutineGoalDay> = {}): RoutineGoalDay {
  return {
    dueDate: '2026-12-23',
    entryCount: 1,
    goalCents: 800,
    lastLoggedAt: new Date('2026-12-23T12:00:00.000Z'),
    taskId: 'task-1',
    totalCents: 100,
    unit: RoutineGoalUnit.GLASSES,
    unitLabel: null,
    ...overrides,
  };
}
export function goalEntryFixture(overrides: Partial<RoutineGoalEntry> = {}): RoutineGoalEntry {
  return {
    amountCents: 100,
    clientId: null,
    dueDate: '2026-12-23',
    id: 'entry-1',
    loggedAt: new Date('2026-12-23T12:00:00.000Z'),
    loggedById: 'user-1',
    taskId: 'task-1',
    ...overrides,
  };
}
export function goalFixture(overrides: Partial<RoutineTaskGoal> = {}): RoutineTaskGoal {
  return {
    amountCents: 800,
    stepCents: 100,
    unit: RoutineGoalUnit.GLASSES,
    unitLabel: null,
    ...overrides,
  };
}
export function goalRepositorySpies(): Record<keyof IRoutineGoalRepository, jest.Mock> {
  return {
    countGoalTasksByRoutine: jest.fn().mockResolvedValue(0),
    deleteEntry: jest.fn(),
    deleteLastEntry: jest.fn(),
    entriesOf: jest.fn().mockResolvedValue([]),
    findDay: jest.fn().mockResolvedValue(null),
    findDays: jest.fn().mockResolvedValue(new Map()),
    findEntry: jest.fn(),
    findEntryByClientId: jest.fn().mockResolvedValue(null),
    findSeries: jest.fn().mockResolvedValue([]),
    insertEntry: jest.fn(),
    setDayGoal: jest.fn().mockResolvedValue(null),
  };
}
