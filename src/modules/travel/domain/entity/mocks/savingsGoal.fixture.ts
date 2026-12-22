import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { TripSavingsSourceKind } from '@travel/domain/enum';
import { ITripSavingsGoalRepository } from '@travel/domain/repository';

export function savingsGoalFixture(
  overrides: Partial<TripSavingsGoalEntity> = {},
): TripSavingsGoalEntity {
  return {
    createdAt: new Date('2026-12-01T12:00:00Z'),
    deadline: '2027-03-01',
    followBudget: false,
    id: 'goal-1',
    sources: [
      {
        accountId: 'acc-1',
        assetId: null,
        capAmount: null,
        id: 'src-1',
        kind: TripSavingsSourceKind.ACCOUNT,
        position: 0,
      },
    ],
    targetAmount: 1500000,
    transferRecurrenceId: null,
    tripId: 'trip-1',
    updatedAt: new Date('2026-12-01T12:00:00Z'),
    ...overrides,
  };
}
export function savingsGoalRepositorySpies(): Record<keyof ITripSavingsGoalRepository, jest.Mock> {
  return {
    clearTransfer: jest.fn(),
    delete: jest.fn(),
    findByOwners: jest.fn(),
    findByTripId: jest.fn(),
    findByTripIds: jest.fn(),
    previewMove: jest.fn(),
    save: jest.fn(),
    setTransfer: jest.fn(),
  };
}
