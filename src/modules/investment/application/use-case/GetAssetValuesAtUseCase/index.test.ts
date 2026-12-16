import { emptyContext } from '@investment/application/service/QuoteContext';
import {
  assetFixture,
  listRowFixture,
  operationFixture,
  quoteFixture,
  quoteRepositorySpies,
  repositorySpies,
} from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';
import { Decimal8 } from '@shared/infra/decimal';

import { GetAssetValuesAtUseCase } from './index';

const investment = repositorySpies();
const quotes = quoteRepositorySpies();
const loader = { load: jest.fn() };
const useCase = new GetAssetValuesAtUseCase(investment as never, quotes as never, loader as never);
const today = '2026-12-11';

function stock() {
  const asset = assetFixture({ id: 'a1', ticker: 'ITSA4' });

  return listRowFixture({
    ...asset,
    operations: [
      operationFixture({
        assetId: 'a1',
        date: '2026-03-10',
        gross: 100000,
        quantity: Decimal8.parse('100'),
        total: 100000,
        unitPrice: Decimal8.parse('10'),
      }),
      operationFixture({
        assetId: 'a1',
        date: '2026-12-03',
        gross: 20000,
        quantity: Decimal8.parse('20'),
        total: 20000,
        unitPrice: Decimal8.parse('10'),
      }),
    ],
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  investment.findValuationsByAssets.mockResolvedValue(new Map());
  quotes.findHistoryBatch.mockResolvedValue([]);
  quotes.findFxHistory.mockResolvedValue([]);
  quotes.findFxOnOrBefore.mockResolvedValue(undefined);
});

describe('GetAssetValuesAtUseCase', () => {
  it('SHOULD value a quoted asset at each date from the closes AND the current quote for today', async () => {
    investment.findAssetRowsByIds.mockResolvedValue([stock()]);
    loader.load.mockResolvedValue({
      ...emptyContext(),
      quotes: new Map([['B3:ITSA4', quoteFixture({ price: Decimal8.parse('11') })]]),
    });
    quotes.findHistoryBatch.mockResolvedValue([
      { close: Decimal8.parse('10'), date: '2026-11-30', market: 'B3', ticker: 'ITSA4' },
    ]);

    const [result] = await useCase.execute({
      assetIds: ['a1'],
      contributions: { from: '2026-12-01', to: today },
      dates: [today, '2026-11-30'],
      today,
    });

    expect(result.values['2026-11-30']).toBe(100000);
    expect(result.values[today]).toBe(132000);
    expect(result.contribution).toBe(20000);
    expect(quotes.findHistoryBatch).toHaveBeenCalledTimes(1);
  });

  it('SHOULD return only owner and status WHEN no date and no period is asked (a source check)', async () => {
    investment.findAssetRowsByIds.mockResolvedValue([
      { ...stock(), status: InvestmentAssetStatus.ARCHIVED },
    ]);

    const [result] = await useCase.execute({
      assetIds: ['a1', 'a1'],
      contributions: null,
      dates: [],
      today,
    });

    expect(result).toMatchObject({ archived: true, id: 'a1', values: {} });
    expect(loader.load).not.toHaveBeenCalled();
  });

  it('SHOULD convert the BUY of a USD asset by the operation rate AND read the dollar once', async () => {
    const usd = listRowFixture({
      ...assetFixture({
        assetClass: InvestmentAssetClass.FOREIGN_STOCK,
        currency: 'USD',
        id: 'aapl',
        ticker: 'AAPL',
      }),
      operations: [
        operationFixture({
          assetId: 'aapl',
          date: '2026-12-02',
          fxRate: '5.00',
          gross: 10000,
          quantity: Decimal8.parse('1'),
          unitPrice: Decimal8.parse('100'),
        }),
        operationFixture({
          assetId: 'aapl',
          date: '2026-12-03',
          fxRate: null,
          gross: 10000,
          quantity: Decimal8.parse('1'),
          unitPrice: Decimal8.parse('100'),
        }),
      ],
    });

    investment.findAssetRowsByIds.mockResolvedValue([usd]);
    loader.load.mockResolvedValue(emptyContext());
    quotes.findFxOnOrBefore.mockResolvedValue('5.00');
    quotes.findFxHistory.mockResolvedValue([{ date: '2026-12-02', rate: '5.00' }]);

    const [result] = await useCase.execute({
      assetIds: ['aapl'],
      contributions: { from: '2026-12-01', to: today },
      dates: [today],
      today,
    });

    expect(result.contribution).toBe(50000);
    expect(quotes.findFxHistory).toHaveBeenCalledTimes(1);
  });

  it('SHOULD return nothing for no ids or ids that do not exist', async () => {
    await expect(
      useCase.execute({ assetIds: [], contributions: null, dates: [today], today }),
    ).resolves.toEqual([]);

    investment.findAssetRowsByIds.mockResolvedValue([]);

    await expect(
      useCase.execute({ assetIds: ['x'], contributions: null, dates: [today], today }),
    ).resolves.toEqual([]);
  });
});
