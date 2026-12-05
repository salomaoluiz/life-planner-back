import { Test } from '@nestjs/testing';

import { quoteRepositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { GetFxRateForDateUseCase } from './index';

export const spies = {
  awesome: { getDailyRate: jest.fn(), getUsdBrl: jest.fn() },
  ptax: { getDailyRate: jest.fn(), getUsdBrl: jest.fn() },
  quotes: quoteRepositorySpies(),
};

export const mocks = {
  input: { currency: 'EUR', date: '2026-04-14', today: '2026-04-20', userId: 'user-1' },
  quote: {
    quotedAt: new Date('2026-04-14T15:00:00.000Z'),
    rate: '6.123400',
    source: 'AWESOMEAPI' as const,
  },
};

export let setup: GetFxRateForDateUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  spies.quotes.findFxHistory.mockResolvedValue([]);
  spies.quotes.saveFxHistory.mockResolvedValue(undefined);

  const module = await Test.createTestingModule({
    providers: [
      GetFxRateForDateUseCase,
      { provide: 'IFxRates', useValue: spies.awesome },
      { provide: 'IPtaxRates', useValue: spies.ptax },
      { provide: 'IQuoteRepository', useValue: spies.quotes },
    ],
  }).compile();

  setup = module.get(GetFxRateForDateUseCase);
});
