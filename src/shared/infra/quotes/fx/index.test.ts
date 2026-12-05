import axios from 'axios';

import { FxRates } from './index';
import { mocks } from './index.mocks';

jest.mock('axios');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('FxRates.getUsdBrl', () => {
  it('SHOULD call AwesomeAPI only (never brapi) AND map the rate', async () => {
    getSpy.mockResolvedValueOnce({ data: mocks.awesome });

    const quote = await new FxRates().getUsdBrl();

    expect(quote).toEqual({
      quotedAt: new Date(1762272000 * 1000),
      rate: '5.560100',
      source: 'AWESOMEAPI',
    });
    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy.mock.calls[0][0]).toContain('awesomeapi');
  });

  it('SHOULD use the fetch time WHEN the timestamp is missing', async () => {
    getSpy.mockResolvedValueOnce({ data: { USDBRL: { bid: '5.5' } } });

    const quote = await new FxRates().getUsdBrl();

    expect(Number.isNaN(quote.quotedAt.getTime())).toBe(false);
  });

  it('SHOULD throw a source error WHEN AwesomeAPI has no rate or fails', async () => {
    getSpy.mockResolvedValueOnce({ data: {} });
    await expect(new FxRates().getUsdBrl()).rejects.toThrow();

    getSpy.mockRejectedValueOnce({ response: { status: 503 } });
    await expect(new FxRates().getUsdBrl()).rejects.toThrow('503');
  });
});

describe('FxRates.getDailyRate (spec 145)', () => {
  it('SHOULD read the live quote of the pair for today or a future day', async () => {
    getSpy.mockResolvedValueOnce({ data: { EURBRL: { bid: '6.1234', timestamp: '1762272000' } } });

    const quote = await new FxRates().getDailyRate('EUR', '2999-01-01');

    expect(quote).toEqual({
      quotedAt: new Date(1762272000 * 1000),
      rate: '6.123400',
      source: 'AWESOMEAPI',
    });
    expect(getSpy.mock.calls[0][0]).toContain('/last/EUR-BRL');
  });

  it('SHOULD read the daily history of that day for a past date', async () => {
    getSpy.mockResolvedValueOnce({ data: [{ bid: '6.2', timestamp: '1762272000' }] });

    const quote = await new FxRates().getDailyRate('EUR', '2026-04-14');

    expect(quote.rate).toBe('6.200000');
    expect(getSpy.mock.calls[0][0]).toContain('/daily/EUR-BRL/1');
    expect(getSpy.mock.calls[0][1]).toMatchObject({
      params: { end_date: '20260414', start_date: '20260414' },
    });
  });

  it('SHOULD throw WHEN the day has no rate or the call fails', async () => {
    getSpy.mockResolvedValueOnce({ data: [] });
    await expect(new FxRates().getDailyRate('EUR', '2026-04-14')).rejects.toThrow();

    getSpy.mockRejectedValueOnce({ response: { status: 503 } });
    await expect(new FxRates().getDailyRate('EUR', '2026-04-14')).rejects.toThrow('503');
  });
});
