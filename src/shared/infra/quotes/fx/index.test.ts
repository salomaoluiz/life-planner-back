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
