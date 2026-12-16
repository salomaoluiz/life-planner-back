import { Test } from '@nestjs/testing';

import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetTripBudgetRowsUseCase } from './index';

// region Mocks

const tripRepositoryMock = { findRows: jest.fn() };
const projectionsMock = { execute: jest.fn() };
const input = {
  accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-id' }],
  actorUserId: 'user-id',
  today: '2027-04-14',
  trip: {
    endDate: '2027-04-26',
    id: 'trip-id',
    owner: OwnerType.USER,
    ownerId: 'user-id',
    startDate: '2027-04-12',
  },
};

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

let setup: GetTripBudgetRowsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tripRepositoryMock.findRows.mockResolvedValue([]);
  projectionsMock.execute.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetTripBudgetRowsUseCase,
      { provide: 'IFinanceTripRepository', useValue: tripRepositoryMock },
      { provide: GetProjectionsUseCase, useValue: projectionsMock },
    ],
  }).compile();

  setup = module.get(GetTripBudgetRowsUseCase);
});

const mocks = {
  input,
  projections: projectionsMock,
  row,
  SystemCategoryKey,
  tripRepository: tripRepositoryMock,
};
const spies = {};

export { mocks, setup, spies };
