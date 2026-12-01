import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { trackedCall } from '../call-reporter';
import { FxQuote, IFxRates, toSourceError } from '../types';

const AWESOME_API = 'https://economia.awesomeapi.com.br/json/last/USD-BRL';
const TIMEOUT_MS = 5000;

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

  // Spec 132 FR 1: AwesomeAPI only; the brapi currency call is gone and PTAX is the next provider of the chain.
  async getUsdBrl(): Promise<FxQuote> {
    return this.fromAwesomeApi();
  }
}
