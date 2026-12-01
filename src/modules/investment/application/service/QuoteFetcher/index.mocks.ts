import { Test } from '@nestjs/testing';

import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { SourceChain } from '@investment/application/service/SourceChain';
import { quoteRepositorySpies } from '@investment/domain/entity/mocks/investment.fixture';
import { EnvService } from '@shared/infra/env/env.service';
import { QuoteResult } from '@shared/infra/quotes/types';

import { QuoteFetcher } from './index';

export const spies = {
  brapi: { getDailyHistory: jest.fn(), getQuotes: jest.fn(), search: jest.fn() },
  finnhub: { getQuotes: jest.fn(), search: jest.fn() },
  fx: { getUsdBrl: jest.fn() },
  logger: { log: jest.fn() },
  marketData,
  ptax: { getUsdBrl: jest.fn() },
  repository: quoteRepositorySpies(),
  yahoo: { getQuotes: jest.fn() },
};

export const mocks = {
  now: new Date('2026-11-04T16:05:00Z'),
  result: (ticker: string, overrides: Partial<QuoteResult> = {}): QuoteResult => ({
    changePercent: '0.48',
    dayHigh: '10.6',
    dayLow: '10.4',
    logoUrl: null,
    name: null,
    previousClose: '10.48',
    price: '10.53',
    quotedAt: new Date('2026-11-04T16:00:00Z'),
    ticker,
    ...overrides,
  }),
};

export let setup: QuoteFetcher;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();
  // Yahoo answers nothing by default: brapi (or Finnhub) is the one under test.
  spies.yahoo.getQuotes.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      QuoteFetcher,
      { provide: 'IBrapiQuotes', useValue: spies.brapi },
      { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
      { provide: 'IYahooQuotes', useValue: spies.yahoo },
      { provide: 'IFxRates', useValue: spies.fx },
      { provide: 'IPtaxRates', useValue: spies.ptax },
      { provide: 'IQuoteRepository', useValue: spies.repository },
      { provide: 'IMarketDataRepository', useValue: spies.marketData },
      { provide: 'ILogger', useValue: spies.logger },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
      { provide: EnvService, useValue: { investmentQuotesBrapiBatchSize: 20 } },
    ],
  }).compile();

  setup = module.get(QuoteFetcher);
});
