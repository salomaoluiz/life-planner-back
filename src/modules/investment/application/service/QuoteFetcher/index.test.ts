import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import { QuoteSourceLimitError } from '@shared/infra/quotes/types';

import { sortOldestFirst } from './index';
import { mocks, setup, spies } from './index.mocks';

function tracked(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    fetchedAt: null,
    market: QuoteMarket.B3,
    ticker: `AAA${String(index).padStart(2, '0')}`,
  }));
}

describe('sortOldestFirst', () => {
  it('SHOULD put never-fetched first, then the oldest, ties by ticker', () => {
    const sorted = sortOldestFirst([
      { fetchedAt: new Date('2026-11-04T10:00:00Z'), market: QuoteMarket.B3, ticker: 'BBB' },
      { fetchedAt: new Date('2026-11-04T09:00:00Z'), market: QuoteMarket.B3, ticker: 'CCC' },
      { fetchedAt: null, market: QuoteMarket.B3, ticker: 'ZZZ' },
      { fetchedAt: null, market: QuoteMarket.B3, ticker: 'AAA' },
    ]);

    expect(sorted.map((symbol) => symbol.ticker)).toEqual(['AAA', 'ZZZ', 'CCC', 'BBB']);
  });
});

describe('fetchMarket B3', () => {
  it('SHOULD ask Yahoo first on an intraday run AND send what it did not return to brapi', async () => {
    spies.yahoo.getQuotes.mockResolvedValue([mocks.result('AAA00')]);
    spies.brapi.getQuotes.mockImplementation(async (tickers: string[]) =>
      tickers.map((ticker) => mocks.result(ticker)),
    );

    const outcome = await setup.fetchMarket(QuoteMarket.B3, tracked(3), {
      closeRun: false,
      now: mocks.now,
    });

    expect(spies.yahoo.getQuotes).toHaveBeenCalledWith(['AAA00', 'AAA01', 'AAA02'], 'B3');
    expect(spies.brapi.getQuotes).toHaveBeenCalledWith(['AAA01', 'AAA02']);
    expect(outcome).toEqual({ failed: [], fetched: 3, missing: [] });
    expect(spies.repository.saveQuotes.mock.calls.map(([rows]) => rows[0].source)).toEqual([
      'YAHOO',
      'BRAPI',
    ]);
  });

  it('SHOULD ask brapi first on the close run, in batches of at most 20, AND save every quote with its history row', async () => {
    spies.brapi.getQuotes.mockImplementation(async (tickers: string[]) =>
      tickers.map((ticker) => mocks.result(ticker)),
    );

    const outcome = await setup.fetchMarket(QuoteMarket.B3, tracked(45), {
      closeRun: true,
      now: mocks.now,
    });

    expect(spies.brapi.getQuotes.mock.calls.map(([batch]) => batch.length)).toEqual([20, 20, 5]);
    expect(spies.yahoo.getQuotes).not.toHaveBeenCalled();
    expect(outcome.fetched).toBe(45);
    expect(spies.repository.saveQuotes.mock.calls[0][0][0]).toMatchObject({
      currency: 'BRL',
      price: '10.53000000',
      source: 'BRAPI',
    });
    expect(spies.repository.saveHistory.mock.calls[0][0][0]).toMatchObject({
      date: '2026-11-04',
      market: 'B3',
    });
  });

  it('SHOULD keep the answered batches AND hand the rest to Yahoo WHEN brapi hits a 429 mid-list', async () => {
    spies.brapi.getQuotes
      .mockImplementationOnce(async (tickers: string[]) => tickers.map((t) => mocks.result(t)))
      .mockRejectedValueOnce(new QuoteSourceLimitError('429'));
    spies.yahoo.getQuotes.mockImplementation(async (tickers: string[]) =>
      tickers.map((t) => mocks.result(t)),
    );

    const outcome = await setup.fetchMarket(QuoteMarket.B3, tracked(45), {
      closeRun: true,
      now: mocks.now,
    });

    expect(spies.brapi.getQuotes).toHaveBeenCalledTimes(2);
    expect(spies.yahoo.getQuotes.mock.calls[0][0]).toHaveLength(25);
    expect(outcome).toEqual({ failed: [], fetched: 45, missing: [] });
    expect(spies.repository.markQuoteErrors).not.toHaveBeenCalled();
  });

  it('SHOULD order the next run so the oldest and never-fetched go first', async () => {
    const first = tracked(3).map((symbol, index) => ({
      ...symbol,
      fetchedAt: index === 0 ? new Date('2026-11-04T16:05:00Z') : null,
    }));

    await setup.fetchMarket(QuoteMarket.B3, first, { closeRun: false, now: mocks.now });

    expect(spies.yahoo.getQuotes.mock.calls[0][0]).toEqual(['AAA01', 'AAA02', 'AAA00']);
  });

  it('SHOULD mark the tickers nobody answered AND log once WHEN every provider fails', async () => {
    spies.yahoo.getQuotes.mockRejectedValue(new Error('down'));
    spies.brapi.getQuotes.mockRejectedValue(new QuoteSourceLimitError('429'));

    const outcome = await setup.fetchMarket(QuoteMarket.B3, tracked(2), {
      closeRun: false,
      now: mocks.now,
    });

    expect(outcome.failed).toEqual(['AAA00', 'AAA01']);
    expect(spies.repository.markQuoteErrors.mock.calls[0][0]).toHaveLength(2);
    expect(spies.repository.saveQuotes).not.toHaveBeenCalled();
    expect(spies.logger.log).toHaveBeenCalledTimes(1);
  });

  it('SHOULD mark missing days AND store the outcome only on the close run', async () => {
    spies.brapi.getQuotes.mockResolvedValue([mocks.result('AAA00'), mocks.result('OTHER')]);

    await setup.fetchMarket(QuoteMarket.B3, tracked(2), { closeRun: false, now: mocks.now });
    expect(spies.repository.markMissing).not.toHaveBeenCalled();
    expect(spies.marketData.saveCloseOutcome).not.toHaveBeenCalled();

    const outcome = await setup.fetchMarket(QuoteMarket.B3, tracked(2), {
      closeRun: true,
      now: mocks.now,
    });

    expect(outcome.missing).toEqual(['AAA01']);
    expect(spies.repository.markMissing).toHaveBeenCalledWith([{ market: 'B3', ticker: 'AAA01' }]);
    expect(spies.marketData.saveCloseOutcome).toHaveBeenCalledWith({
      date: '2026-11-04',
      market: 'B3',
      missing: 1,
    });
  });

  it('SHOULD not save anything WHEN no source returns anything', async () => {
    spies.brapi.getQuotes.mockResolvedValue([]);

    await setup.fetchMarket(QuoteMarket.B3, tracked(1), { closeRun: false, now: mocks.now });

    expect(spies.repository.saveQuotes).not.toHaveBeenCalled();
  });

  it('SHOULD keep the market date of the quote (a holiday repeats the previous day, no new row)', async () => {
    spies.brapi.getQuotes.mockResolvedValue([
      mocks.result('AAA00', { quotedAt: new Date('2026-11-03T20:55:00Z') }),
    ]);

    await setup.fetchMarket(QuoteMarket.B3, tracked(1), { closeRun: true, now: mocks.now });

    expect(spies.repository.saveHistory.mock.calls[0][0][0].date).toBe('2026-11-03');
  });
});

describe('fetchMarket US', () => {
  it('SHOULD fetch one symbol per call from Finnhub in USD', async () => {
    spies.finnhub.getQuotes.mockImplementation(async (tickers: string[]) =>
      tickers.map((ticker) => mocks.result(ticker)),
    );
    const symbols = [
      { fetchedAt: null, market: QuoteMarket.US, ticker: 'AAPL' },
      { fetchedAt: null, market: QuoteMarket.US, ticker: 'VOO' },
    ];

    await setup.fetchMarket(QuoteMarket.US, symbols, { closeRun: false, now: mocks.now });

    expect(spies.finnhub.getQuotes.mock.calls).toEqual([[['AAPL']], [['VOO']]]);
    expect(spies.repository.saveQuotes.mock.calls[0][0][0]).toMatchObject({
      currency: 'USD',
      source: 'FINNHUB',
    });
  });

  it('SHOULD use Yahoo for the tickers Finnhub could not answer', async () => {
    spies.finnhub.getQuotes.mockRejectedValue(new QuoteSourceLimitError('timeout'));
    spies.yahoo.getQuotes.mockResolvedValue([mocks.result('AAPL')]);

    const outcome = await setup.fetchMarket(
      QuoteMarket.US,
      [{ fetchedAt: null, market: QuoteMarket.US, ticker: 'AAPL' }],
      { closeRun: false, now: mocks.now },
    );

    expect(outcome.fetched).toBe(1);
    expect(spies.repository.saveQuotes.mock.calls[0][0][0].source).toBe('YAHOO');
  });
});

describe('fetchFx', () => {
  it('SHOULD save the latest rate AND the daily history row from AwesomeAPI', async () => {
    spies.fx.getUsdBrl.mockResolvedValue({
      quotedAt: new Date('2026-11-04T16:00:00Z'),
      rate: '5.560100',
      source: 'AWESOMEAPI',
    });

    const fx = await setup.fetchFx(mocks.now);

    expect(fx).toMatchObject({ pair: 'USD-BRL', rate: '5.560100' });
    expect(spies.repository.saveFxHistory).toHaveBeenCalledWith([
      { date: '2026-11-04', pair: 'USD-BRL', rate: '5.560100', source: 'AWESOMEAPI' },
    ]);
    expect(spies.ptax.getUsdBrl).not.toHaveBeenCalled();
  });

  it('SHOULD fall back to PTAX WHEN AwesomeAPI fails', async () => {
    spies.fx.getUsdBrl.mockRejectedValue(new Error('down'));
    spies.ptax.getUsdBrl.mockResolvedValue({
      quotedAt: new Date('2026-11-04T16:00:00Z'),
      rate: '5.500000',
      source: 'PTAX',
    });

    expect(await setup.fetchFx(mocks.now)).toMatchObject({ rate: '5.500000', source: 'PTAX' });
  });

  it('SHOULD return null AND log WHEN every source fails', async () => {
    spies.fx.getUsdBrl.mockRejectedValue(new Error('down'));
    spies.ptax.getUsdBrl.mockRejectedValue(new Error('down'));

    expect(await setup.fetchFx(mocks.now)).toBeNull();
    expect(spies.logger.log).toHaveBeenCalledTimes(1);
    expect(spies.repository.saveFx).not.toHaveBeenCalled();
  });
});
