import { IMarketDataDatasource } from '@investment/data/repository/datasource/IMarketDataDatasource';

import { MarketDataRepository } from './index';

const names = [
  'findAnswers',
  'findCloseOutcomes',
  'findEventFetches',
  'findUsage',
  'markEventErrors',
  'markEventsFetched',
  'recordCall',
  'saveAnswer',
  'saveCloseOutcome',
] as const;

const spies = Object.fromEntries(names.map((name) => [name, jest.fn()])) as Record<
  (typeof names)[number],
  jest.Mock
>;

const setup = new MarketDataRepository(spies as unknown as IMarketDataDatasource);

beforeEach(() => {
  jest.clearAllMocks();
});

export { setup, spies };
