import { TripCurrencyPlanEntity, TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { ITripCurrencyRepository } from '@travel/domain/repository';

export function currencyRepositorySpies(): Record<keyof ITripCurrencyRepository, jest.Mock> {
  return {
    countWallets: jest.fn(),
    deletePlan: jest.fn(),
    findActiveAlerts: jest.fn(),
    findPlan: jest.fn(),
    findPlansByTrips: jest.fn(),
    findWallets: jest.fn(),
    markAlertSent: jest.fn(),
    markWallet: jest.fn(),
    savePlan: jest.fn(),
    setLeftoverKept: jest.fn(),
    setOpeningRate: jest.fn(),
    unmarkWallet: jest.fn(),
  };
}
export function planFixture(
  overrides: Partial<TripCurrencyPlanEntity> = {},
): TripCurrencyPlanEntity {
  return {
    alertLastSentOn: null,
    alertRate: '5.500000',
    currency: 'USD',
    targetAmount: 150000,
    tripId: 'trip-1',
    updatedAt: new Date('2026-12-15T10:00:00.000Z'),
    ...overrides,
  };
}
export function walletFixture(overrides: Partial<TripWalletEntity> = {}): TripWalletEntity {
  return {
    accountId: 'wallet-1',
    createdAt: new Date('2026-12-15T10:00:00.000Z'),
    id: 'mark-1',
    leftoverKeptAt: null,
    markedBy: 'user-1',
    openingRate: null,
    tripId: 'trip-1',
    ...overrides,
  };
}
