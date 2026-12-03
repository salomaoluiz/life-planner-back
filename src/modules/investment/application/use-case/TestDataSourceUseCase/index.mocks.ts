import { Test } from '@nestjs/testing';

import { DataSourceAccess } from '@investment/application/service/DataSourceAccess';
import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { SourceChain } from '@investment/application/service/SourceChain';
import { EnvService } from '@shared/infra/env/env.service';

import { TestDataSourceUseCase } from './index';

export const spies = {
  access: { assertInvestor: jest.fn() },
  b3: { getEvents: jest.fn() },
  brapi: { getQuotes: jest.fn() },
  finnhub: { getQuotes: jest.fn() },
  fx: { getUsdBrl: jest.fn() },
  marketData,
  nasdaq: { getDividends: jest.fn() },
  ptax: { getUsdBrl: jest.fn() },
  yahoo: { getQuotes: jest.fn() },
};

const env = {
  b3EventsEnabled: true,
  brapiJobSharePercent: 85,
  brapiMonthlyLimit: 1000,
  brapiToken: 'your-brapi-token',
  finnhubToken: 'your-finnhub-token',
  marketDataCircuitMinutes: 60,
  nasdaqEnabled: true,
  ptaxEnabled: true,
  yahooEnabled: true,
};

export let setup: TestDataSourceUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();
  spies.access.assertInvestor.mockResolvedValue(undefined);

  const module = await Test.createTestingModule({
    providers: [
      TestDataSourceUseCase,
      { provide: 'IBrapiQuotes', useValue: spies.brapi },
      { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
      { provide: 'INasdaqQuotes', useValue: spies.nasdaq },
      { provide: 'IYahooQuotes', useValue: spies.yahoo },
      { provide: 'IB3Events', useValue: spies.b3 },
      { provide: 'IFxRates', useValue: spies.fx },
      { provide: 'IPtaxRates', useValue: spies.ptax },
      { provide: DataSourceAccess, useValue: spies.access },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
      { provide: EnvService, useValue: env },
    ],
  }).compile();

  setup = module.get(TestDataSourceUseCase);
});
