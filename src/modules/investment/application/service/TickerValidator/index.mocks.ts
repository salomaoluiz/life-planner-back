import { Test } from '@nestjs/testing';

import { HistoryBackfill } from '@investment/application/service/HistoryBackfill';
import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { QuoteFetcher } from '@investment/application/service/QuoteFetcher';
import { SourceChain } from '@investment/application/service/SourceChain';

import { TickerValidator } from './index';

export const spies = {
  backfill: { queue: jest.fn() },
  brapi: { getListings: jest.fn(), getQuotes: jest.fn() },
  fetcher: { save: jest.fn() },
  finnhub: { getQuotes: jest.fn() },
  marketData,
  yahoo: { getQuotes: jest.fn() },
};

export let setup: TickerValidator;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();
  spies.yahoo.getQuotes.mockRejectedValue(new Error('yahoo down'));

  const module = await Test.createTestingModule({
    providers: [
      TickerValidator,
      { provide: 'IBrapiQuotes', useValue: spies.brapi },
      { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
      { provide: 'IYahooQuotes', useValue: spies.yahoo },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
      { provide: QuoteFetcher, useValue: spies.fetcher },
      { provide: HistoryBackfill, useValue: spies.backfill },
    ],
  }).compile();

  setup = module.get(TickerValidator);
});
