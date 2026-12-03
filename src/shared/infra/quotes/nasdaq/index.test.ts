import axios from 'axios';

import { QuoteSourceLimitError, QuoteSourceNoDataError } from '../types';
import { NasdaqQuotes } from './index';

jest.mock('axios');

const get = axios.get as jest.Mock;

function answer(rows: unknown) {
  get.mockResolvedValue({ data: { data: { dividends: { rows } } } });
}

describe('NasdaqQuotes', () => {
  let nasdaq: NasdaqQuotes;

  beforeEach(() => {
    jest.resetAllMocks();
    nasdaq = new NasdaqQuotes();
  });

  it('SHOULD map the cash dividends with ISO dates, a plain amount AND a null undeclared payment date', async () => {
    answer([
      {
        amount: '$0.27',
        currency: 'USD',
        exOrEffDate: '11/12/2026',
        paymentDate: '11/16/2026',
        type: 'Cash',
      },
      { amount: '$0.26', exOrEffDate: '08/10/2026', paymentDate: 'N/A', type: 'Cash' },
      { amount: '$0.10', exOrEffDate: '05/11/2026', paymentDate: '05/14/2026', type: 'Stock' },
      { amount: '$0.00', exOrEffDate: '02/09/2026', paymentDate: '02/12/2026', type: 'Cash' },
    ]);

    expect(await nasdaq.getDividends('aapl')).toEqual([
      { amountPerUnit: '0.27', currency: 'USD', exDate: '2026-11-12', paymentDate: '2026-11-16' },
      { amountPerUnit: '0.26', currency: 'USD', exDate: '2026-08-10', paymentDate: null },
    ]);
    expect(get).toHaveBeenCalledWith(
      'https://api.nasdaq.com/api/quote/AAPL/dividends',
      expect.objectContaining({ params: { assetclass: 'stocks' } }),
    );
  });

  it('SHOULD fail with no data WHEN the answer has no rows', async () => {
    answer(null);

    await expect(nasdaq.getDividends('AAPL')).rejects.toBeInstanceOf(QuoteSourceNoDataError);
  });

  it('SHOULD map an HTTP failure to a source error', async () => {
    get.mockRejectedValue({ response: { status: 429 } });

    await expect(nasdaq.getDividends('AAPL')).rejects.toBeInstanceOf(QuoteSourceLimitError);
  });

  it('SHOULD reject an invalid ticker', async () => {
    await expect(nasdaq.getDividends('a b')).rejects.toThrow('Invalid ticker');
  });
});
