import { Test } from '@nestjs/testing';

import { FetchMarketEventsUseCase } from '@investment/application/use-case/FetchMarketEventsUseCase';
import {
  corporateEventFixture,
  corporateEventRepositorySpies,
} from '@investment/domain/entity/mocks/corporateEvent.fixture';
import { InvestmentAssetClass, InvestmentOperationType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { Decimal8 } from '@shared/infra/decimal';

import { RefreshCorporateEventsUseCase } from './index';

export const spies = {
  events: corporateEventRepositorySpies(),
  fetchEvents: { execute: jest.fn() },
};

export const mocks = {
  buy: {
    createdAt: new Date('2026-01-01T00:00:00Z'),
    date: '2026-01-10',
    id: 'op-1',
    quantity: Decimal8.parse('315'),
    total: 318594,
    type: InvestmentOperationType.BUY,
  },
  event: corporateEventFixture({
    bonusPercent: '10',
    id: 'ev-1',
    ratioFrom: null,
    ratioTo: null,
    recordDate: '2026-11-18',
    type: 'BONUS' as never,
  }),
  fetched: {
    corporate: [
      {
        bonusPercent: '10',
        bonusUnitCost: null,
        currency: 'BRL',
        eventKey: 'B3:MGLU3:BONUS:2026-11-18',
        fetchedAt: new Date('2026-11-19T22:00:00Z'),
        market: QuoteMarket.B3,
        ratioFrom: null,
        ratioTo: null,
        recordDate: '2026-11-18',
        source: 'b3',
        ticker: 'MGLU3',
        type: 'BONUS' as never,
      },
    ],
    income: [],
    keys: [{ market: QuoteMarket.B3, ticker: 'MGLU3' }],
  },
};

export function inputsOf(operations: unknown[]) {
  return {
    assets: [
      {
        assetClass: InvestmentAssetClass.BR_STOCK,
        assetId: 'asset-1',
        market: QuoteMarket.B3,
        operations,
        ticker: 'MGLU3',
      },
    ],
    existing: [] as string[],
  };
}

export let setup: RefreshCorporateEventsUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.events.runExclusive.mockImplementation(async (_key: number, fn: () => Promise<void>) => {
    await fn();
    return true;
  });
  spies.fetchEvents.execute.mockResolvedValue(mocks.fetched);
  spies.events.upsertEvents.mockImplementation(async (rows: unknown[]) => rows.length);
  spies.events.findEvents.mockResolvedValue([mocks.event]);
  spies.events.findSuggestionInputs.mockResolvedValue(inputsOf([mocks.buy]));
  spies.events.createSuggestions.mockResolvedValue(1);

  const module = await Test.createTestingModule({
    providers: [
      RefreshCorporateEventsUseCase,
      { provide: 'ICorporateEventRepository', useValue: spies.events },
      { provide: FetchMarketEventsUseCase, useValue: spies.fetchEvents },
    ],
  }).compile();

  setup = module.get(RefreshCorporateEventsUseCase);
});
