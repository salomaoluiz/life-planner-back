import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';
import { ITripSettlementRepository } from '@travel/domain/repository';

export function settlementFixture(
  overrides: Partial<TripSettlementEntity> = {},
): TripSettlementEntity {
  return {
    amount: 50000,
    amountBrl: 50000,
    createdBy: 'user-1',
    currency: 'BRL',
    date: '2027-03-22',
    financeMode: TripSettlementFinanceMode.NONE,
    from: { household: false, travelerIds: ['traveler-2'] },
    fxRate: null,
    fxRateSource: null,
    id: 'settlement-1',
    kind: TripSettlementKind.PAYMENT,
    linkedPreviousCategoryId: null,
    note: null,
    to: { household: true, travelerIds: ['traveler-1'] },
    transactionId: null,
    tripId: 'trip-1',
    ...overrides,
  };
}
export function settlementRepositorySpies(): Record<keyof ITripSettlementRepository, jest.Mock> {
  return {
    count: jest.fn(),
    countByTravelers: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    find: jest.fn(),
    findAll: jest.fn(),
    findByTransaction: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
  };
}
