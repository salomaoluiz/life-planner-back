import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripDatasource } from './index';

const spies = {
  bookingCount: jest.fn(),
  budgetCount: jest.fn(),
  budgetDeleteMany: jest.fn(),
  budgetLineDeleteMany: jest.fn(),
  calendarFeedDeleteMany: jest.fn(),
  checklistCount: jest.fn(),
  currencyPlanCount: jest.fn(),
  currencyPlanDeleteMany: jest.fn(),
  destinationCreate: jest.fn(),
  destinationDeleteMany: jest.fn(),
  destinationFindMany: jest.fn(),
  destinationUpdate: jest.fn(),
  executeRaw: jest.fn(),
  guestExpenseCount: jest.fn(),
  itineraryDayCount: jest.fn(),
  itineraryItemCount: jest.fn(),
  packingCount: jest.fn(),
  placeCategoryCreate: jest.fn(),
  placeCategoryFindFirst: jest.fn(),
  placeFindMany: jest.fn(),
  placeGroupBy: jest.fn(),
  placeUpdateMany: jest.fn(),
  queryRaw: jest.fn(),
  savingsGoalCount: jest.fn(),
  savingsGoalFindUnique: jest.fn(),
  savingsGoalUpdate: jest.fn(),
  savingsSourceCount: jest.fn(),
  savingsSourceDeleteMany: jest.fn(),
  settlementCount: jest.fn(),
  shareCount: jest.fn(),
  splitSettingsCount: jest.fn(),
  travelerCreate: jest.fn(),
  travelerDeleteMany: jest.fn(),
  travelerFindMany: jest.fn(),
  travelerUpdate: jest.fn(),
  travelerUpdateMany: jest.fn(),
  tripCreate: jest.fn(),
  tripDelete: jest.fn(),
  tripDeleteMany: jest.fn(),
  tripFindMany: jest.fn(),
  tripFindUnique: jest.fn(),
  tripFindUniqueOrThrow: jest.fn(),
  tripGroupBy: jest.fn(),
  tripUpdate: jest.fn(),
  walletCount: jest.fn(),
};
const client = {
  $executeRaw: spies.executeRaw,
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  trip: {
    create: spies.tripCreate,
    delete: spies.tripDelete,
    deleteMany: spies.tripDeleteMany,
    findMany: spies.tripFindMany,
    findUnique: spies.tripFindUnique,
    findUniqueOrThrow: spies.tripFindUniqueOrThrow,
    groupBy: spies.tripGroupBy,
    update: spies.tripUpdate,
  },
  tripBooking: { count: spies.bookingCount },
  tripBudget: { count: spies.budgetCount, deleteMany: spies.budgetDeleteMany },
  tripBudgetLine: { deleteMany: spies.budgetLineDeleteMany },
  tripCalendarFeed: { deleteMany: spies.calendarFeedDeleteMany },
  tripChecklistItem: { count: spies.checklistCount },
  tripCurrencyPlan: { count: spies.currencyPlanCount, deleteMany: spies.currencyPlanDeleteMany },
  tripDestination: {
    create: spies.destinationCreate,
    deleteMany: spies.destinationDeleteMany,
    findMany: spies.destinationFindMany,
    update: spies.destinationUpdate,
  },
  tripExpenseShare: { count: spies.shareCount },
  tripGuestExpense: { count: spies.guestExpenseCount },
  tripItineraryDay: { count: spies.itineraryDayCount },
  tripItineraryItem: { count: spies.itineraryItemCount },
  tripPackingItem: { count: spies.packingCount },
  tripPlace: {
    findMany: spies.placeFindMany,
    groupBy: spies.placeGroupBy,
    updateMany: spies.placeUpdateMany,
  },
  tripPlaceCategory: { create: spies.placeCategoryCreate, findFirst: spies.placeCategoryFindFirst },
  tripSavingsGoal: {
    count: spies.savingsGoalCount,
    findUnique: spies.savingsGoalFindUnique,
    update: spies.savingsGoalUpdate,
  },
  tripSavingsGoalSource: {
    count: spies.savingsSourceCount,
    deleteMany: spies.savingsSourceDeleteMany,
  },
  tripSettlement: { count: spies.settlementCount },
  tripSplitSettings: { count: spies.splitSettingsCount },
  tripTraveler: {
    create: spies.travelerCreate,
    deleteMany: spies.travelerDeleteMany,
    findMany: spies.travelerFindMany,
    update: spies.travelerUpdate,
    updateMany: spies.travelerUpdateMany,
  },
  tripWallet: { count: spies.walletCount },
};

async function setup(): Promise<TripDatasource> {
  jest.resetAllMocks();
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );

  const module = await Test.createTestingModule({
    providers: [TripDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(TripDatasource);
}

export { setup, spies };
