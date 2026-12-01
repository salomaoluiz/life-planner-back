import axios from 'axios';

import { QuoteSourceNoDataError } from '../types';
import { PtaxRates } from './index';

jest.mock('axios');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('PtaxRates.getUsdBrl', () => {
  it('SHOULD map the first quotation with a rate', async () => {
    getSpy.mockResolvedValueOnce({
      data: { value: [{ cotacaoCompra: 5.4321, dataHoraCotacao: '2026-11-30 13:06:00.000' }] },
    });

    const quote = await new PtaxRates().getUsdBrl();

    expect(quote).toMatchObject({ rate: '5.432100', source: 'PTAX' });
  });

  it('SHOULD walk back WHEN a day has no quotation (weekend or holiday)', async () => {
    getSpy
      .mockResolvedValueOnce({ data: { value: [] } })
      .mockResolvedValueOnce({ data: { value: [{ cotacaoCompra: 5.5 }] } });

    const quote = await new PtaxRates().getUsdBrl();

    expect(quote.rate).toBe('5.500000');
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('SHOULD throw no-data WHEN a week has no quotation AND a source error WHEN the call fails', async () => {
    getSpy.mockResolvedValue({ data: {} });
    await expect(new PtaxRates().getUsdBrl()).rejects.toBeInstanceOf(QuoteSourceNoDataError);

    getSpy.mockReset();
    getSpy.mockRejectedValueOnce({ response: { status: 503 } });
    await expect(new PtaxRates().getUsdBrl()).rejects.toThrow('503');
  });
});
