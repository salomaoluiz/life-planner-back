import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripDatasource } from './index';

const spies = {
  budgetDeleteMany: jest.fn(),
  budgetLineDeleteMany: jest.fn(),
  calendarFeedDeleteMany: jest.fn(),
  currencyPlanDeleteMany: jest.fn(),
  destinationCreate: jest.fn(),
  destinationDeleteMany: jest.fn(),
  destinationFindMany: jest.fn(),
  destinationUpdate: jest.fn(),
  executeRaw: jest.fn(),
  placeCategoryCreate: jest.fn(),
  placeCategoryFindFirst: jest.fn(),
  placeFindMany: jest.fn(),
  placeUpdateMany: jest.fn(),
  queryRaw: jest.fn(),
  savingsGoalFindUnique: jest.fn(),
  savingsGoalUpdate: jest.fn(),
  savingsSourceCount: jest.fn(),
  savingsSourceDeleteMany: jest.fn(),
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
  tripBudget: { deleteMany: spies.budgetDeleteMany },
  tripBudgetLine: { deleteMany: spies.budgetLineDeleteMany },
  tripCalendarFeed: { deleteMany: spies.calendarFeedDeleteMany },
  tripCurrencyPlan: { deleteMany: spies.currencyPlanDeleteMany },
  tripDestination: {
    create: spies.destinationCreate,
    deleteMany: spies.destinationDeleteMany,
    findMany: spies.destinationFindMany,
    update: spies.destinationUpdate,
  },
  tripPlace: { findMany: spies.placeFindMany, updateMany: spies.placeUpdateMany },
  tripPlaceCategory: { create: spies.placeCategoryCreate, findFirst: spies.placeCategoryFindFirst },
  tripSavingsGoal: {
    findUnique: spies.savingsGoalFindUnique,
    update: spies.savingsGoalUpdate,
  },
  tripSavingsGoalSource: {
    count: spies.savingsSourceCount,
    deleteMany: spies.savingsSourceDeleteMany,
  },
  tripTraveler: {
    create: spies.travelerCreate,
    deleteMany: spies.travelerDeleteMany,
    findMany: spies.travelerFindMany,
    update: spies.travelerUpdate,
    updateMany: spies.travelerUpdateMany,
  },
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
