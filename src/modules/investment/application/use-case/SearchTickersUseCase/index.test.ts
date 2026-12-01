import { ServiceUnavailableException } from '@nestjs/common';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup, spies } from './index.mocks';

function brapiAnswer(kinds: Record<string, string> = { ITSA4: 'STOCK' }) {
  return { kinds, results: [mocks.result] };
}

describe('SearchTickersUseCase', () => {
  it('SHOULD search brapi with ONE call for B3 AND map the item with currency, exchange and class', async () => {
    spies.brapi.searchWithKinds.mockResolvedValue(brapiAnswer());

    const items = await setup.execute({ market: 'B3' as never, q: ' itsa ' });

    expect(spies.brapi.searchWithKinds).toHaveBeenCalledTimes(1);
    expect(spies.brapi.searchWithKinds).toHaveBeenCalledWith('itsa');
    expect(items).toEqual([
      {
        assetClass: 'BR_STOCK',
        changePercent: '0.48',
        currency: 'BRL',
        exchange: 'B3',
        logoUrl: 'https://example.com/logo.svg',
        market: 'B3',
        name: 'Itausa PN',
        price: '10.53',
        ticker: 'ITSA4',
      },
    ]);
  });

  it('SHOULD search Finnhub for US in USD', async () => {
    spies.finnhub.search.mockResolvedValue([{ ...mocks.result, ticker: 'AAPL' }]);

    const items = await setup.execute({ market: 'US' as never, q: 'appl' });

    expect(items[0]).toMatchObject({
      assetClass: 'FOREIGN_STOCK',
      currency: 'USD',
      market: 'US',
      ticker: 'AAPL',
    });
    expect(spies.brapi.searchWithKinds).not.toHaveBeenCalled();
  });

  it('SHOULD answer from Yahoo WHEN brapi is out of quota (100%) with a 200', async () => {
    spies.marketData.findUsage.mockResolvedValue([
      {
        calls: 1000,
        circuitOpenUntil: null,
        consecutiveFailures: 0,
        lastError: null,
        lastErrorAt: null,
        lastSuccessAt: null,
        month: '2026-11',
        provider: 'BRAPI',
      },
    ]);
    spies.yahoo.search.mockResolvedValue({ kinds: { ITSA4: 'UNKNOWN' }, results: [mocks.result] });

    const items = await setup.execute({ market: 'B3' as never, q: 'itsa' });

    expect(spies.brapi.searchWithKinds).not.toHaveBeenCalled();
    expect(spies.yahoo.search).toHaveBeenCalledWith('itsa', 'B3');
    expect(items).toHaveLength(1);
    expect(items[0].assetClass).toBeNull();
  });

  it('SHOULD answer from the cache for 10 minutes per (market, normalized query)', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-04T16:00:00Z'));
    spies.brapi.searchWithKinds.mockResolvedValue(brapiAnswer({}));

    await setup.execute({ market: 'B3' as never, q: 'ITSA' });
    await setup.execute({ market: 'B3' as never, q: 'itsa' });

    expect(spies.brapi.searchWithKinds).toHaveBeenCalledTimes(1);

    jest.setSystemTime(new Date('2026-11-04T16:11:00Z'));
    await setup.execute({ market: 'B3' as never, q: 'itsa' });

    expect(spies.brapi.searchWithKinds).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('SHOULD answer 503 QUOTE_SOURCE_UNAVAILABLE WHEN every source fails AND not cache the failure', async () => {
    spies.brapi.searchWithKinds.mockRejectedValue(new Error('no token'));
    spies.yahoo.search.mockRejectedValue(new Error('down'));

    await expect(setup.execute({ market: 'B3' as never, q: 'itsa' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    spies.brapi.searchWithKinds.mockResolvedValue({ kinds: {}, results: [] });
    expect(await setup.execute({ market: 'B3' as never, q: 'itsa' })).toEqual([]);
  });

  it('SHOULD give each B3 row the class of its kind AND null for Fiagro, unknown or missing kinds', async () => {
    spies.brapi.searchWithKinds.mockResolvedValue({
      kinds: { BTHF11: 'REIT', IBOV11: 'UNKNOWN', RZAG11: 'FIAGRO' },
      results: ['BTHF11', 'RZAG11', 'IBOV11', 'ZZZZ11'].map((ticker) => ({
        ...mocks.result,
        ticker,
      })),
    });

    const items = await setup.execute({ market: 'B3' as never, q: 'hf11' });

    expect(items.map((item) => item.assetClass)).toEqual(['BR_REIT', null, null, null]);
  });

  it('SHOULD refuse a query shorter than 2 or longer than 20 characters', async () => {
    await expect(setup.execute({ market: 'B3' as never, q: 'i' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      setup.execute({ market: 'B3' as never, q: 'x'.repeat(21) }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
