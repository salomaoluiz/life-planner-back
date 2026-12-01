import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { EnvService } from '@shared/infra/env/env.service';

import { trackedCall } from '../call-reporter';
import { Throttle } from '../throttle';
import {
  CorporateEventResult,
  IB3Events,
  IncomeEventResult,
  IncomeEventType,
  MarketEvents,
  normalizeTicker,
  QuoteSourceNoDataError,
  QuoteSourceUnavailableError,
  toSourceError,
} from '../types';

const B3_API =
  'https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetListedSupplementCompany';
const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 10 * 60 * 1000;
// The class code of an ISIN (`BR` + issuer + `ACN` + CLASS + check digit) by the ticker number: `OR` common, `PR`
// preferred, `PA`/`PB`/`PC`/`PD` preferred A-D. Units and funds (11) and other suffixes keep every row.
const ISIN_CLASS: Record<string, string> = {
  '3': 'OR',
  '4': 'PR',
  '5': 'PA',
  '6': 'PB',
  '7': 'PC',
  '8': 'PD',
};

interface RawCash {
  assetIssued?: string;
  isinCode?: string;
  label?: string;
  lastDatePrior?: string;
  paymentDate?: string;
  rate?: string;
  relatedTo?: string;
}
interface RawStock {
  assetIssued?: string;
  factor?: string;
  isinCode?: string;
  label?: string;
  lastDatePrior?: string;
}
interface RawSupplement {
  cashDividends?: RawCash[];
  stockDividends?: RawStock[];
}

// A row of another share class of the same issuer is not this ticker's.
function matchesClass(
  row: { assetIssued?: string; isinCode?: string },
  shareClass?: string,
): boolean {
  const isin = row.assetIssued ?? row.isinCode ?? '';

  return !shareClass || isin.length < 11 || isin.slice(9, 11) === shareClass;
}
function plain(value: string | undefined): string {
  return (value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}
// `dd/MM/yyyy` to `YYYY-MM-DD`.
function asDay(value: string | undefined): null | string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value ?? '').trim());

  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}
// B3 writes decimals with a comma and thousands with a dot (`1.234,5678`).
function asNumber(value: string | undefined): number {
  return Number((value ?? '').replace(/\./g, '').replace(',', '.'));
}
function toCorporate(row: RawStock, ticker: string): CorporateEventResult[] {
  const recordDate = asDay(row.lastDatePrior);
  const factor = asNumber(row.factor);
  const label = plain(row.label);

  if (!recordDate || !(factor > 0)) {
    return [];
  }
  if (label.includes('DESDOBRAMENTO')) {
    return factor > 1
      ? [
          {
            currency: 'BRL',
            ratioFrom: '1',
            ratioTo: String(factor),
            recordDate,
            ticker,
            type: 'SPLIT',
          },
        ]
      : [];
  }
  if (label.includes('GRUPAMENTO')) {
    return factor < 1
      ? [
          {
            currency: 'BRL',
            ratioFrom: String(Number((1 / factor).toFixed(8))),
            ratioTo: '1',
            recordDate,
            ticker,
            type: 'REVERSE_SPLIT',
          },
        ]
      : [];
  }
  if (label.includes('BONIFICACAO') && factor <= 1000) {
    return [{ bonusPercent: String(factor), currency: 'BRL', recordDate, ticker, type: 'BONUS' }];
  }

  return [];
}
function toType(label: string | undefined): IncomeEventType {
  const text = plain(label);

  if (text.includes('JUROS SOBRE CAPITAL') || text.startsWith('JRS')) {
    return 'JCP';
  }
  if (text.includes('RENDIMENTO')) {
    return 'YIELD';
  }

  return text.includes('DIVIDENDO') ? 'DIVIDEND' : 'OTHER';
}

// Spec 132: B3's public listed-companies provisions. The issuer code is the first four letters of the ticker; an
// issuer the endpoint does not know (funds, for instance) answers "no data" and the chain moves to the next source.
@Injectable()
export class B3Events implements IB3Events {
  private readonly cache = new Map<string, { at: number; supplement: RawSupplement }>();
  private readonly throttle = new Throttle(1000);

  constructor(private readonly env: EnvService) {}

  async getEvents(symbol: string): Promise<MarketEvents> {
    if (!this.env.b3EventsEnabled) {
      throw new QuoteSourceUnavailableError('b3');
    }

    const ticker = normalizeTicker(symbol);
    const issuer = /^[A-Z0-9]{4}/.exec(ticker)?.[0];

    if (!issuer) {
      throw new QuoteSourceNoDataError('B3 issuer code not found');
    }

    const supplement = await this.supplementOf(issuer);

    // Only the rows of the asked ticker's class: the cash rows carry the share type (`ON`, `PN`, `UNT`).
    const shareClass = ISIN_CLASS[/\d+$/.exec(ticker)?.[0] ?? ''];
    const income: IncomeEventResult[] = (supplement.cashDividends ?? []).flatMap((row) => {
      if (!matchesClass(row, shareClass)) {
        return [];
      }

      const exDate = asDay(row.lastDatePrior);
      const amount = asNumber(row.rate);

      return exDate && amount > 0
        ? [
            {
              amountPerUnit: String(amount),
              currency: 'BRL',
              exDate,
              paymentDate: asDay(row.paymentDate),
              ticker,
              type: toType(row.label),
            },
          ]
        : [];
    });
    const corporate = (supplement.stockDividends ?? [])
      .filter((row) => matchesClass(row, shareClass))
      .flatMap((row) => toCorporate(row, ticker));

    return { corporate, income };
  }

  // One call per issuer (spec 132 FR 1): every ticker of the same issuer reuses the answer for a few minutes.
  private async supplementOf(issuer: string): Promise<RawSupplement> {
    const cached = this.cache.get(issuer);

    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.supplement;
    }

    const payload = Buffer.from(
      JSON.stringify({ issuingCompany: issuer, language: 'pt-br' }),
    ).toString('base64');

    await this.throttle.wait();

    let data: unknown;
    let status = 200;

    try {
      ({ data, status } = await trackedCall('B3', async () =>
        axios.get<unknown>(`${B3_API}/${payload}`, {
          timeout: TIMEOUT_MS,
          // An unknown issuer is "no data", not a provider failure (it must not open the circuit).
          validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
        }),
      ));
    } catch (error) {
      throw toSourceError(error);
    }

    if (status === 404) {
      throw new QuoteSourceNoDataError('B3 does not know this issuer');
    }

    const supplement = (Array.isArray(data) ? data[0] : data) as RawSupplement | undefined;

    if (!supplement || (!supplement.cashDividends && !supplement.stockDividends)) {
      throw new QuoteSourceNoDataError('B3 answered without provisions');
    }

    this.cache.set(issuer, { at: Date.now(), supplement });

    return supplement;
  }
}
