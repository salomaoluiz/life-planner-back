import { Test } from '@nestjs/testing';

import {
  gateWith,
  spies as marketData,
  resetMarketData,
} from '@investment/application/service/MarketDataGate/index.mocks';
import { SourceChain } from '@investment/application/service/SourceChain';

import { SearchTickersUseCase } from './index';

export const spies = {
  brapi: { searchWithKinds: jest.fn() },
  finnhub: { search: jest.fn() },
  marketData,
  yahoo: { search: jest.fn() },
};

export const mocks = {
  result: {
    changePercent: '0.48',
    logoUrl: 'https://example.com/logo.svg',
    name: 'Itausa PN',
    price: '10.53',
    quotedAt: new Date(),
    ticker: 'ITSA4',
  },
};

export let setup: SearchTickersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  resetMarketData();

  const module = await Test.createTestingModule({
    providers: [
      SearchTickersUseCase,
      { provide: 'IBrapiQuotes', useValue: spies.brapi },
      { provide: 'IFinnhubQuotes', useValue: spies.finnhub },
      { provide: 'IYahooQuotes', useValue: spies.yahoo },
      { provide: SourceChain, useValue: new SourceChain(gateWith(), spies.marketData as never) },
    ],
  }).compile();

  setup = module.get(SearchTickersUseCase);
});
