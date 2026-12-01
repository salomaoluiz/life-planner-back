import axios from 'axios';

import { QuoteSourceLimitError, QuoteSourceUnavailableError } from '../types';
import { FinnhubQuotes } from './index';
import { envWith, mocks } from './index.mocks';

jest.mock('axios');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
  getSpy.mockResolvedValue({ data: mocks.rawQuote });
});

describe('FinnhubQuotes.getQuotes', () => {
  it('SHOULD call /quote once per symbol AND map c, dp, h, l, pc and t', async () => {
    const quotes = await new FinnhubQuotes(envWith('your-token')).getQuotes(['aapl', 'VOO']);

    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(getSpy.mock.calls[0]).toEqual([
      'https://finnhub.io/api/v1/quote',
      { params: { symbol: 'AAPL', token: 'your-token' }, timeout: 5000 },
    ]);
    expect(quotes[0]).toEqual({
      changePercent: '1.24',
      dayHigh: '232.1',
      dayLow: '228.9',
      logoUrl: null,
      name: null,
      previousClose: '228.57',
      price: '231.4',
      quotedAt: new Date(1762272000 * 1000),
      ticker: 'AAPL',
    });
  });

  it('SHOULD skip a symbol Finnhub answers with price 0 (unknown symbol)', async () => {
    getSpy.mockResolvedValue({ data: { c: 0, t: 0 } });

    expect(await new FinnhubQuotes(envWith('your-token')).getQuotes(['XYZW'])).toEqual([]);
  });

  it('SHOULD throw QuoteSourceUnavailableError WHEN there is no token', async () => {
    await expect(new FinnhubQuotes(envWith()).getQuotes(['AAPL'])).rejects.toBeInstanceOf(
      QuoteSourceUnavailableError,
    );
  });

  it('SHOULD throw QuoteSourceLimitError WHEN Finnhub answers 429', async () => {
    getSpy.mockRejectedValue({ response: { status: 429 } });

    await expect(
      new FinnhubQuotes(envWith('your-token')).getQuotes(['AAPL']),
    ).rejects.toBeInstanceOf(QuoteSourceLimitError);
  });
});

describe('FinnhubQuotes.search', () => {
  it('SHOULD quote the matching symbols AND take the name from the search', async () => {
    getSpy
      .mockResolvedValueOnce({
        data: { result: [{ description: 'APPLE INC', symbol: 'AAPL' }, { symbol: 'AAPL.SW' }] },
      })
      .mockResolvedValueOnce({ data: mocks.rawQuote });

    const results = await new FinnhubQuotes(envWith('your-token')).search('appl');

    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ name: 'APPLE INC', ticker: 'AAPL' });
  });

  it('SHOULD keep a share-class dot AND drop a foreign listing suffix', async () => {
    getSpy
      .mockResolvedValueOnce({
        data: {
          result: [
            { description: 'BERKSHIRE HATHAWAY INC-CL B', symbol: 'BRK.B' },
            { description: 'BERKSHIRE HATHAWAY INC-CL A', symbol: 'BRK.A' },
            { description: 'APPLE INC', symbol: 'AAPL.SW' },
            { description: 'BROOKS MACDONALD GROUP PLC', symbol: 'BRK.L' },
          ],
        },
      })
      .mockResolvedValueOnce({ data: mocks.rawQuote })
      .mockResolvedValueOnce({ data: mocks.rawQuote });

    const results = await new FinnhubQuotes(envWith('your-token')).search('BRK');

    expect(getSpy).toHaveBeenCalledTimes(3);
    expect(getSpy.mock.calls[1][1]).toEqual({
      params: { symbol: 'BRK.B', token: 'your-token' },
      timeout: 5000,
    });
    expect(getSpy.mock.calls[2][1]).toEqual({
      params: { symbol: 'BRK.A', token: 'your-token' },
      timeout: 5000,
    });
    expect(results.map((result) => result.ticker)).toEqual(['BRK.B', 'BRK.A']);
  });

  it('SHOULD return [] WHEN the search finds nothing', async () => {
    getSpy.mockResolvedValueOnce({ data: {} });

    expect(await new FinnhubQuotes(envWith('your-token')).search('zzz')).toEqual([]);
  });
});

describe('FinnhubQuotes.getIncomeEvents (spec 107)', () => {
  it('SHOULD map the dividends of one symbol as gross per share in USD', async () => {
    getSpy.mockResolvedValue({
      data: [
        { amount: 0.25, currency: 'USD', date: '2026-11-10', payDate: '2026-11-17' },
        { amount: 0, date: '2026-08-10' },
        { amount: 1 },
      ],
    });

    const events = await new FinnhubQuotes(envWith('your-token')).getIncomeEvents('aapl');

    expect(getSpy).toHaveBeenCalledWith(
      'https://finnhub.io/api/v1/stock/dividend',
      expect.objectContaining({
        params: expect.objectContaining({ symbol: 'AAPL', token: 'your-token' }),
      }),
    );
    expect(events).toEqual([
      {
        amountPerUnit: '0.25',
        currency: 'USD',
        exDate: '2026-11-10',
        paymentDate: '2026-11-17',
        ticker: 'AAPL',
        type: 'DIVIDEND',
      },
    ]);
  });

  it('SHOULD accept the `{ data }` envelope', async () => {
    getSpy.mockResolvedValue({ data: { data: [{ amount: 1, date: '2026-11-10' }] } });

    const [event] = await new FinnhubQuotes(envWith('your-token')).getIncomeEvents('AAPL');

    expect(event).toMatchObject({ currency: 'USD', paymentDate: null });
  });

  it('SHOULD return [] WHEN the plan has no dividends endpoint (403)', async () => {
    getSpy.mockRejectedValue(Object.assign(new Error('Forbidden'), { response: { status: 403 } }));

    expect(await new FinnhubQuotes(envWith('your-token')).getIncomeEvents('AAPL')).toEqual([]);
  });

  it('SHOULD throw WHEN the token is missing OR the source is rate limited', async () => {
    await expect(new FinnhubQuotes(envWith()).getIncomeEvents('AAPL')).rejects.toBeInstanceOf(
      QuoteSourceUnavailableError,
    );

    getSpy.mockRejectedValue({ response: { status: 429 } });

    await expect(
      new FinnhubQuotes(envWith('your-token')).getIncomeEvents('AAPL'),
    ).rejects.toBeInstanceOf(QuoteSourceLimitError);
  });
});

describe('FinnhubQuotes.getCorporateEvents (spec 108)', () => {
  it('SHOULD map splits AND reverse splits, with the data-com the day before the effective date', async () => {
    getSpy.mockResolvedValue({
      data: [
        { date: '2026-08-25', fromFactor: 1, symbol: 'AAPL', toFactor: 4 },
        { date: '2026-03-01', fromFactor: 10, symbol: 'AAPL', toFactor: 1 },
        { date: '2026-02-01', fromFactor: 1, symbol: 'AAPL', toFactor: 1 },
        { date: '2026-02-01', fromFactor: 0, symbol: 'AAPL', toFactor: 1 },
        { fromFactor: 1, toFactor: 2 },
      ],
    });

    const events = await new FinnhubQuotes(envWith('your-token')).getCorporateEvents('aapl');

    expect(getSpy).toHaveBeenCalledWith(
      'https://finnhub.io/api/v1/stock/split',
      expect.objectContaining({
        params: expect.objectContaining({ symbol: 'AAPL', token: 'your-token' }),
      }),
    );
    expect(events).toEqual([
      {
        currency: 'USD',
        ratioFrom: '1',
        ratioTo: '4',
        recordDate: '2026-08-24',
        ticker: 'AAPL',
        type: 'SPLIT',
      },
      {
        currency: 'USD',
        ratioFrom: '10',
        ratioTo: '1',
        recordDate: '2026-02-28',
        ticker: 'AAPL',
        type: 'REVERSE_SPLIT',
      },
    ]);
  });

  it('SHOULD return [] WHEN the plan has no splits endpoint (403)', async () => {
    getSpy.mockRejectedValue(Object.assign(new Error('Forbidden'), { response: { status: 403 } }));

    expect(await new FinnhubQuotes(envWith('your-token')).getCorporateEvents('AAPL')).toEqual([]);
  });

  it('SHOULD throw WHEN the token is missing OR the source is rate limited', async () => {
    await expect(new FinnhubQuotes(envWith()).getCorporateEvents('AAPL')).rejects.toBeInstanceOf(
      QuoteSourceUnavailableError,
    );

    getSpy.mockRejectedValue({ response: { status: 429 } });

    await expect(
      new FinnhubQuotes(envWith('your-token')).getCorporateEvents('AAPL'),
    ).rejects.toBeInstanceOf(QuoteSourceLimitError);
  });
});

describe('FinnhubQuotes.getEvents (spec 132)', () => {
  it('SHOULD return income AND corporate events together', async () => {
    getSpy.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [] });

    expect(await new FinnhubQuotes(envWith('your-token')).getEvents('AAPL')).toEqual({
      corporate: [],
      income: [],
    });
  });
});
