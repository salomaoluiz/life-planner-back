import { Test } from '@nestjs/testing';

import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { SourceChain } from '@investment/application/service/SourceChain';
import { quoteRepositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { MarketEvents } from '@shared/infra/quotes/types';

import { FetchMarketEventsUseCase } from './index';

export const spies = {
  b3: { getEvents: jest.fn() },
  finnhub: { getEvents: jest.fn() },
  logger: { log: jest.fn() },
  marketData: {
    ...marketData,
    findEventFetches: jest.fn(),
    markEventErrors: jest.fn(),
    markEventsFetched: jest.fn(),
  },
  nasdaq: { getDividends: jest.fn() },
  quotes: quoteRepositorySpies(),
  yahoo: { getEvents: jest.fn() },
};

export const mocks = {
  events: (ticker: string): MarketEvents => ({
    corporate: [
      {
        currency: 'BRL',
        ratioFrom: '1',
        ratioTo: '2',
        recordDate: '2026-10-01',
        ticker,
        type: 'SPLIT',
      },
    ],
    income: [
      {
        amountPerUnit: '0.5',
        currency: 'BRL',
        exDate: '2026-11-03',
        paymentDate: '2026-11-20',
        ticker,
        type: 'JCP',
      },
    ],
  }),
  tracked: (market: QuoteMarket, tickers: string[]) =>
    tickers.map((ticker) => ({ fetchedAt: null, market, ticker })),
};

export let setup: FetchMarketEventsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();
  spies.marketData.findEventFetches.mockResolvedValue([]);
  spies.quotes.runExclusive.mockImplementation(async (_key: number, fn: () => Promise<void>) => {
    await fn();
    return true;
  });
  spies.quotes.findTrackedSymbols.mockResolvedValue(mocks.tracked(QuoteMarket.B3, ['PETR4']));
  spies.yahoo.getEvents.mockRejectedValue(new Error('yahoo down'));

  const module = await Test.createTestingModule({
    providers: [
      FetchMarketEventsUseCase,
      { provide: 'IQuoteRepository', useValue: spies.quotes },
      { provide: 'IMarketDataRepository', useValue: spies.marketData },
      { provide: 'IB3Events', useValue: spies.b3 },
      { provide: 'IYahooQuotes', useValue: spies.yahoo },
      { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
      { provide: 'INasdaqQuotes', useValue: spies.nasdaq },
      { provide: 'ILogger', useValue: spies.logger },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
    ],
  }).compile();

  setup = module.get(FetchMarketEventsUseCase);
});
