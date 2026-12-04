import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { trackedCall } from '../call-reporter';
import { FxQuote, IFxRates, QuoteSourceNoDataError, toSourceError } from '../types';

const AWESOME_BASE = 'https://economia.awesomeapi.com.br/json';
const AWESOME_API = `${AWESOME_BASE}/last/USD-BRL`;
const TIMEOUT_MS = 5000;

interface AwesomeDay {
  bid?: string;
  timestamp?: string;
}
interface AwesomeResponse {
  USDBRL?: { bid?: string; timestamp?: string };
}

// USD-BRL commercial rate from AwesomeAPI (no token).
function fromSeconds(value: string | undefined): Date {
  const seconds = Number(value);

  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date();
}
// 6 places, positive; anything else is treated as "no rate".
function parseRate(value: string | undefined): null | string {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? number.toFixed(6) : null;
}

@Injectable()
export class FxRates implements IFxRates {
  private async fromAwesomeApi(): Promise<FxQuote> {
    try {
      const { data } = await trackedCall('AWESOMEAPI', async () =>
        axios.get<AwesomeResponse>(AWESOME_API, { timeout: TIMEOUT_MS }),
      );
      const rate = parseRate(data.USDBRL?.bid);
      if (!rate) {
        throw new Error('AwesomeAPI answered without a USD-BRL rate');
      }
      return { quotedAt: fromSeconds(data.USDBRL?.timestamp), rate, source: 'AWESOMEAPI' };
    } catch (error) {
      throw toSourceError(error);
    }
  }

  // Spec 145 FR 12: today (or later) reads the live quote, a past day the daily history of that day.
  async getDailyRate(currency: string, date: string): Promise<FxQuote> {
    const pair = `${currency}-BRL`;
    const today = new Date().toISOString().slice(0, 10);

    try {
      let day: AwesomeDay | undefined;

      if (date >= today) {
        const { data } = await trackedCall('AWESOMEAPI', async () =>
          axios.get<Record<string, AwesomeDay>>(`${AWESOME_BASE}/last/${pair}`, {
            timeout: TIMEOUT_MS,
          }),
        );
        day = data[`${currency}BRL`];
      } else {
        const compact = date.replace(/-/g, '');
        const { data } = await trackedCall('AWESOMEAPI', async () =>
          axios.get<AwesomeDay[]>(`${AWESOME_BASE}/daily/${pair}/1`, {
            params: { end_date: compact, start_date: compact },
            timeout: TIMEOUT_MS,
          }),
        );
        day = Array.isArray(data) ? data[0] : undefined;
      }

      const rate = parseRate(day?.bid);
      if (!rate) {
        throw new QuoteSourceNoDataError(`AwesomeAPI answered without a ${pair} rate`);
      }

      return { quotedAt: fromSeconds(day?.timestamp), rate, source: 'AWESOMEAPI' };
    } catch (error) {
      throw toSourceError(error);
    }
  }

  // Spec 132 FR 1: AwesomeAPI only; the brapi currency call is gone and PTAX is the next provider of the chain.
  async getUsdBrl(): Promise<FxQuote> {
    return this.fromAwesomeApi();
  }
}
