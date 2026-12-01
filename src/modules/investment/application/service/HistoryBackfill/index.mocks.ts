import { Test } from '@nestjs/testing';

import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { SourceChain } from '@investment/application/service/SourceChain';
import { quoteRepositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { HistoryBackfill } from './index';

export const spies = {
  brapi: { getDailyHistory: jest.fn() },
  logger: { log: jest.fn() },
  marketData,
  repository: quoteRepositorySpies(),
};

export let setup: HistoryBackfill;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();

  const module = await Test.createTestingModule({
    providers: [
      HistoryBackfill,
      { provide: 'IBrapiQuotes', useValue: spies.brapi },
      { provide: 'IQuoteRepository', useValue: spies.repository },
      { provide: 'ILogger', useValue: spies.logger },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
    ],
  }).compile();

  setup = module.get(HistoryBackfill);
});
