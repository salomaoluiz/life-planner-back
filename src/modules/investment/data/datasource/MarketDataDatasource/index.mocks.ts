import { Database } from '@shared/infra/db/Database';

import { MarketDataDatasource } from './index';

const spies = {
  answerFindMany: jest.fn(),
  answerUpsert: jest.fn(),
  closeUpsert: jest.fn(),
  executeRaw: jest.fn(),
  fetchFindMany: jest.fn(),
  fetchUpsert: jest.fn(),
  queryRaw: jest.fn(),
  usageFindMany: jest.fn(),
};

const database = {
  client: {
    $executeRaw: spies.executeRaw,
    $queryRaw: spies.queryRaw,
    investmentEventFetch: { findMany: spies.fetchFindMany, upsert: spies.fetchUpsert },
    marketDataAnswer: { findMany: spies.answerFindMany, upsert: spies.answerUpsert },
    marketDataCloseOutcome: { upsert: spies.closeUpsert },
    marketDataUsage: { findMany: spies.usageFindMany },
  },
} as unknown as Database;

const setup = new MarketDataDatasource(database);

beforeEach(() => {
  jest.clearAllMocks();
});

export { setup, spies };
