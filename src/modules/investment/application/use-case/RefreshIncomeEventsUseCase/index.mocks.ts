import { Test } from '@nestjs/testing';

import { FetchMarketEventsUseCase } from '@investment/application/use-case/FetchMarketEventsUseCase';
import {
  incomeEventFixture,
  incomeRepositorySpies,
} from '@investment/domain/entity/mocks/income.fixture';
import { InvestmentAssetClass, InvestmentOperationType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { Decimal8 } from '@shared/infra/decimal';

import { RefreshIncomeEventsUseCase } from './index';

export const spies = {
  fetchEvents: { execute: jest.fn() },
  incomes: incomeRepositorySpies(),
};

export const mocks = {
  buy: {
    createdAt: new Date('2026-01-01T00:00:00Z'),
    date: '2026-01-10',
    id: 'op-1',
    quantity: Decimal8.parse('300'),
    total: 100000,
    type: InvestmentOperationType.BUY,
  },
  event: incomeEventFixture({ id: 'ev-1', ticker: 'ITSA4' }),
  fetched: {
    corporate: [],
    income: [
      {
        amountPerUnit: '0.47',
        currency: 'BRL',
        eventKey: 'B3:ITSA4:DIVIDEND:2026-11-21',
        exDate: '2026-11-21',
        fetchedAt: new Date('2026-11-10T22:00:00Z'),
        market: QuoteMarket.B3,
        paymentDate: '2026-12-19',
        source: 'b3',
        ticker: 'ITSA4',
        type: 'DIVIDEND' as never,
      },
    ],
    keys: [{ market: QuoteMarket.B3, ticker: 'ITSA4' }],
  },
};

export let setup: RefreshIncomeEventsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.incomes.runExclusive.mockImplementation(async (_key: number, fn: () => Promise<void>) => {
    await fn();
    return true;
  });
  spies.fetchEvents.execute.mockResolvedValue(mocks.fetched);
  spies.incomes.upsertEvents.mockImplementation(async (rows: unknown[]) => rows);
  spies.incomes.deleteStaleSuggestions.mockResolvedValue(0);
  spies.incomes.findEvents.mockResolvedValue([mocks.event]);
  spies.incomes.findSuggestionInputs.mockResolvedValue({
    assets: [
      {
        assetClass: InvestmentAssetClass.BR_STOCK,
        assetId: 'asset-1',
        market: QuoteMarket.B3,
        operations: [mocks.buy],
        ticker: 'ITSA4',
      },
    ],
    existing: [],
    incomes: [],
    series: [],
  });
  spies.incomes.createSuggestions.mockResolvedValue(1);

  const module = await Test.createTestingModule({
    providers: [
      RefreshIncomeEventsUseCase,
      { provide: 'IIncomeRepository', useValue: spies.incomes },
      { provide: FetchMarketEventsUseCase, useValue: spies.fetchEvents },
    ],
  }).compile();

  setup = module.get(RefreshIncomeEventsUseCase);
});
