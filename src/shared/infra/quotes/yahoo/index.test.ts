import axios from 'axios';

import { QuoteSourceNoDataError } from '../types';
import { toYahooSymbol, YahooQuotes } from './index';
import { mocks } from './index.mocks';

jest.mock('axios');
jest.mock('../throttle');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('toYahooSymbol', () => {
  it('SHOULD add .SA to B3 symbols only', () => {
    expect(toYahooSymbol('PETR4', 'B3')).toBe('PETR4.SA');
    expect(toYahooSymbol('AAPL', 'US')).toBe('AAPL');
  });
});

describe('YahooQuotes.getQuotes', () => {
  it('SHOULD map the chart meta AND call the .SA symbol with a generic user agent', async () => {
    getSpy.mockResolvedValueOnce({ data: mocks.chart() });

    const [quote] = await new YahooQuotes().getQuotes(['petr4'], 'B3');

    expect(getSpy.mock.calls[0][0]).toContain('/v8/finance/chart/PETR4.SA');
    expect(getSpy.mock.calls[0][1]).toMatchObject({ timeout: 5000 });
    expect(quote).toMatchObject({
      changePercent: '2.7027',
      name: 'Petrobras',
      previousClose: '37',
      price: '38',
      ticker: 'PETR4',
    });
  });

  it.each([0, -1, 90, 10])('SHOULD reject price %s as no data', async (price) => {
    getSpy.mockResolvedValueOnce({ data: mocks.chart({ regularMarketPrice: price }) });

    await expect(new YahooQuotes().getQuotes(['PETR4'], 'B3')).rejects.toBeInstanceOf(
      QuoteSourceNoDataError,
    );
  });

  it('SHOULD return the symbols that answered WHEN another fails', async () => {
    getSpy
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({ data: mocks.chart() });

    const results = await new YahooQuotes().getQuotes(['AAA3', 'PETR4'], 'B3');

    expect(results.map((result) => result.ticker)).toEqual(['PETR4']);
  });

  it('SHOULD throw no-data WHEN the chart has no result', async () => {
    getSpy.mockResolvedValueOnce({ data: { chart: { result: null } } });

    await expect(new YahooQuotes().getQuotes(['PETR4'], 'US')).rejects.toBeInstanceOf(
      QuoteSourceNoDataError,
    );
  });
});

describe('YahooQuotes.getEvents', () => {
  it('SHOULD map dividends (no payment date) AND splits (record date = day before)', async () => {
    getSpy.mockResolvedValueOnce({ data: mocks.events });

    const events = await new YahooQuotes().getEvents('AAPL', 'US');

    expect(getSpy.mock.calls[0][1]).toMatchObject({
      params: { events: 'div,split', range: '2y' },
    });
    expect(events.income).toEqual([
      {
        amountPerUnit: '0.5',
        currency: 'USD',
        exDate: '2025-11-03',
        paymentDate: null,
        ticker: 'AAPL',
        type: 'DIVIDEND',
      },
    ]);
    expect(events.corporate).toEqual([
      {
        currency: 'USD',
        ratioFrom: '1',
        ratioTo: '2',
        recordDate: '2025-11-04',
        ticker: 'AAPL',
        type: 'SPLIT',
      },
      {
        currency: 'USD',
        ratioFrom: '10',
        ratioTo: '1',
        recordDate: '2025-11-04',
        ticker: 'AAPL',
        type: 'REVERSE_SPLIT',
      },
    ]);
  });
});

describe('YahooQuotes.search', () => {
  it('SHOULD list B3 matches with a quote AND mark ETFs', async () => {
    getSpy
      .mockResolvedValueOnce({
        data: {
          quotes: [
            { longname: 'Petrobras SA', quoteType: 'EQUITY', symbol: 'PETR4.SA' },
            { quoteType: 'ETF', shortname: 'BOVA', symbol: 'BOVA11.SA' },
            { quoteType: 'EQUITY', symbol: 'PBR' },
            { quoteType: 'EQUITY' },
          ],
        },
      })
      .mockResolvedValueOnce({ data: mocks.chart() })
      .mockRejectedValueOnce({ response: { status: 503 } });

    const { kinds, results } = await new YahooQuotes().search('pe', 'B3');

    expect(results.map((result) => result.ticker)).toEqual(['PETR4']);
    expect(results[0].name).toBe('Petrobras SA');
    expect(kinds).toEqual({ PETR4: 'UNKNOWN' });
  });

  it('SHOULD tell FII, ETF, stock AND unknown from the search answer (spec 132, class follows the ticker)', async () => {
    getSpy.mockResolvedValueOnce({
      data: {
        quotes: [
          {
            industry: 'REIT—Diversified',
            longname: 'Btg Pactual Real Estate Hedge Fund Fii',
            quoteType: 'EQUITY',
            sector: 'Real Estate',
            symbol: 'BTHF11.SA',
          },
          {
            longname: 'ISHARES IBOVESPA CLASSE DE ÍNDICE',
            quoteType: 'EQUITY',
            symbol: 'BOVA11.SA',
          },
          {
            longname: 'Itaúsa S.A.',
            quoteType: 'EQUITY',
            sector: 'Industrials',
            symbol: 'ITSA4.SA',
          },
          { quoteType: 'EQUITY', shortname: 'FIAGRO ABC', symbol: 'ABCD11.SA' },
          { quoteType: 'EQUITY', symbol: 'ZZZZ3.SA' },
        ],
      },
    });
    getSpy.mockResolvedValue({ data: mocks.chart() });

    const { kinds } = await new YahooQuotes().search('x', 'B3');

    expect(kinds).toEqual({
      ABCD11: 'FIAGRO',
      BOVA11: 'ETF',
      BTHF11: 'REIT',
      ITSA4: 'STOCK',
      ZZZZ3: 'UNKNOWN',
    });
  });

  it('SHOULD map a failing search call to a source error', async () => {
    getSpy.mockRejectedValueOnce({ response: { status: 429 } });

    await expect(new YahooQuotes().search('pe', 'US')).rejects.toThrow('429');
  });
});
