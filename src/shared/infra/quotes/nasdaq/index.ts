import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { trackedCall } from '../call-reporter';
import { Throttle } from '../throttle';
import {
  INasdaqQuotes,
  NasdaqDividend,
  normalizeTicker,
  QuoteSourceNoDataError,
  toSourceError,
} from '../types';

const NASDAQ_API = 'https://api.nasdaq.com/api/quote';
const TIMEOUT_MS = 5000;
const USER_AGENT = 'Mozilla/5.0 (compatible; LifePlanner/1.0)';

interface RawDividendRow {
  amount?: null | string;
  currency?: null | string;
  exOrEffDate?: null | string;
  paymentDate?: null | string;
  type?: null | string;
}
interface RawDividends {
  data?: { dividends?: { rows?: null | RawDividendRow[] } | null } | null;
}

// `MM/DD/YYYY` -> `YYYY-MM-DD`; anything else (`N/A`, empty) is "no date".
function asDay(value: null | string | undefined): null | string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value ?? '').trim());

  return match ? `${match[3]}-${match[1]}-${match[2]}` : null;
}
// `$0.27` -> `0.27`.
function asAmount(value: null | string | undefined): null | string {
  const text = (value ?? '').replace(/[$,\s]/g, '');

  return /^\d+(\.\d+)?$/.test(text) && Number(text) > 0 ? text : null;
}

// fix-8: public dividends endpoint of the NASDAQ quote page (unofficial, no key). It fills the payment date that
// Yahoo never returns for a US dividend. One request per second at most.
@Injectable()
export class NasdaqQuotes implements INasdaqQuotes {
  private readonly throttle = new Throttle(1000);

  async getDividends(symbol: string): Promise<NasdaqDividend[]> {
    const ticker = normalizeTicker(symbol);

    await this.throttle.wait();

    let body: RawDividends;

    try {
      const response = await trackedCall('NASDAQ', async () =>
        axios.get<RawDividends>(`${NASDAQ_API}/${encodeURIComponent(ticker)}/dividends`, {
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
          params: { assetclass: 'stocks' },
          timeout: TIMEOUT_MS,
        }),
      );

      body = response.data;
    } catch (error) {
      throw toSourceError(error);
    }

    const rows = body?.data?.dividends?.rows;

    if (!Array.isArray(rows)) {
      throw new QuoteSourceNoDataError('NASDAQ answered without dividends');
    }

    return rows.flatMap((row) => {
      const exDate = asDay(row.exOrEffDate);
      const amountPerUnit = asAmount(row.amount);

      if (!exDate || !amountPerUnit || (row.type && row.type.toLowerCase() !== 'cash')) {
        return [];
      }

      return [
        {
          amountPerUnit,
          currency: row.currency ?? 'USD',
          exDate,
          paymentDate: asDay(row.paymentDate),
        },
      ];
    });
  }
}
