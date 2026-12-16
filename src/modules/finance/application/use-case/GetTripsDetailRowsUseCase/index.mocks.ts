import { Test } from '@nestjs/testing';

import { TripRow } from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetTripsDetailRowsUseCase } from './index';

// region Mocks

const tripRepositoryMock = { findRowsByTrips: jest.fn() };

function row(overrides: Partial<TripRow> = {}): TripRow {
  return {
    accountId: null,
    accountName: null,
    amountEstimated: false,
    bookingId: null,
    cardTitle: null,
    categoryIcon: 'cart',
    categoryIconColor: '#000000',
    categoryId: 'cat-food',
    categoryName: 'Food',
    createdAt: new Date('2027-04-10T00:00:00Z'),
    creditCardId: null,
    currency: 'BRL',
    date: '2027-04-12',
    description: 'Dinner',
    id: 'row-id',
    installmentCount: null,
    installmentNumber: null,
    installmentPlanId: null,
    local: null,
    occurrenceNumber: null,
    owner: OwnerType.USER,
    ownerId: 'user-id',
    paid: null,
    projected: false,
    recurrenceId: null,
    splitDescription: null,
    splitId: null,
    systemKey: null,
    transferDescription: null,
    transferId: null,
    type: TransactionType.EXPENSE,
    value: 1000,
    ...overrides,
  };
}

// endregion Mocks

let setup: GetTripsDetailRowsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tripRepositoryMock.findRowsByTrips.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetTripsDetailRowsUseCase,
      { provide: 'IFinanceTripRepository', useValue: tripRepositoryMock },
    ],
  }).compile();

  setup = module.get(GetTripsDetailRowsUseCase);
});

const mocks = { row, tripRepository: tripRepositoryMock };
const spies = {};

export { mocks, setup, spies };
