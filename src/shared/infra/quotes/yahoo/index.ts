import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { trackedCall } from '../call-reporter';
import { Throttle } from '../throttle';
import {
  B3TickerKind,
  CorporateEventResult,
  IncomeEventResult,
  IYahooQuotes,
  MarketEvents,
  normalizeTicker,
  QuoteResult,
  QuoteSourceNoDataError,
  TickerSearchResult,
  toSourceError,
  YahooMarket,
} from '../types';

const YAHOO_API = 'https://query1.finance.yahoo.com';
const TIMEOUT_MS = 5000;
const MAX_SEARCH_RESULTS = 5;
// Generic user agent: no personal data.
const USER_AGENT = 'Mozilla/5.0 (compatible; LifePlanner/1.0)';
const MAX_JUMP = 0.5;

interface RawChart {
  chart?: { result?: null | RawChartResult[] };
}
interface RawChartResult {
  events?: {
    dividends?: Record<string, { amount?: number; date?: number }>;
    splits?: Record<string, { date?: number; denominator?: number; numerator?: number }>;
  };
  meta?: {
    chartPreviousClose?: number;
    currency?: string;
    longName?: string;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketPrice?: number;
    regularMarketTime?: number;
    shortName?: string;
    symbol?: string;
  };
}
interface RawSearch {
  quotes?: {
    exchange?: string;
    industry?: string;
    longname?: string;
    quoteType?: string;
    sector?: string;
    shortname?: string;
    symbol?: string;
  }[];
}

function day(seconds: number | undefined): null | string {
  return typeof seconds === 'number' && seconds > 0
    ? new Date(seconds * 1000).toISOString().slice(0, 10)
    : null;
}
function dayBefore(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);

  date.setUTCDate(date.getUTCDate() - 1);

  return date.toISOString().slice(0, 10);
}
// B3 symbols carry the `.SA` suffix at Yahoo; the rest of the system never sees it.
interface SearchItem {
  industry?: string;
  longname?: string;
  quoteType?: string;
  sector?: string;
  shortname?: string;
}

export function toYahooSymbol(ticker: string, market: YahooMarket): string {
  return market === 'B3' ? `${ticker}.SA` : ticker;
}

function fromYahooSymbol(symbol: string, market: YahooMarket): string {
  return market === 'B3' ? symbol.replace(/\.SA$/i, '').toUpperCase() : symbol.toUpperCase();
}
function plain(value: string | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

// Spec 132: Yahoo has no instrument kind for B3, so it is read from what the search answer says: a REIT industry or
// "FII" / "Fundo de Investimento Imobiliario" in the name is a FII, an index fund or ETF name an ETF, and a listed
// company with a sector a stock. Anything else stays UNKNOWN (no class is forced, like brapi without a sub-type).
function kindOf(item: SearchItem): B3TickerKind {
  const name = plain(`${item.longname ?? ''} ${item.shortname ?? ''}`);

  if (/FI-?AGRO/.test(name)) {
    return 'FIAGRO';
  }
  if (item.industry?.startsWith('REIT') || /\bFII\b|IMOBILIARIO/.test(name)) {
    return 'REIT';
  }
  if (item.quoteType === 'ETF' || /\b(ETF|INDICE|ISHARES)\b/.test(name)) {
    return 'ETF';
  }

  return item.sector ? 'STOCK' : 'UNKNOWN';
}

// Spec 132: unofficial Yahoo Finance JSON endpoints. Any parsing problem is a provider failure (the chain falls to
// the next source); a price <= 0 or more than 50% away from the previous close is rejected as "no data".
@Injectable()
export class YahooQuotes implements IYahooQuotes {
  private readonly throttle = new Throttle(1000);

  private async chart(symbol: string, params: Record<string, string>): Promise<RawChartResult> {
    await this.throttle.wait();

    try {
      const { data } = await trackedCall('YAHOO', async () =>
        axios.get<RawChart>(`${YAHOO_API}/v8/finance/chart/${encodeURIComponent(symbol)}`, {
          headers: { 'User-Agent': USER_AGENT },
          params,
          timeout: TIMEOUT_MS,
        }),
      );
      const result = data?.chart?.result?.[0];

      if (!result) {
        throw new QuoteSourceNoDataError('Yahoo answered without data');
      }

      return result;
    } catch (error) {
      throw error instanceof QuoteSourceNoDataError ? error : toSourceError(error);
    }
  }

  private toQuote(raw: RawChartResult, ticker: string): QuoteResult {
    const meta = raw.meta;
    const price = meta?.regularMarketPrice;

    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      throw new QuoteSourceNoDataError('Yahoo answered an invalid price');
    }

    const previous = meta?.chartPreviousClose;

    if (typeof previous === 'number' && previous > 0 && Math.abs(price / previous - 1) > MAX_JUMP) {
      throw new QuoteSourceNoDataError('Yahoo answered a price too far from the previous close');
    }

    const changePercent =
      typeof previous === 'number' && previous > 0
        ? (((price - previous) / previous) * 100).toFixed(4)
        : null;
    const time = meta?.regularMarketTime ? new Date(meta.regularMarketTime * 1000) : new Date();

    return {
      changePercent,
      dayHigh:
        typeof meta?.regularMarketDayHigh === 'number' ? String(meta.regularMarketDayHigh) : null,
      dayLow:
        typeof meta?.regularMarketDayLow === 'number' ? String(meta.regularMarketDayLow) : null,
      logoUrl: null,
      name: meta?.longName ?? meta?.shortName ?? null,
      previousClose: typeof previous === 'number' ? String(previous) : null,
      price: String(price),
      quotedAt: Number.isNaN(time.getTime()) ? new Date() : time,
      ticker,
    };
  }

  // One request per symbol, sequential; a symbol that fails or is rejected is left out and the rest still answer.
  async getQuotes(symbols: string[], market: YahooMarket): Promise<QuoteResult[]> {
    const results: QuoteResult[] = [];
    let lastError: unknown;

    for (const symbol of symbols) {
      const ticker = normalizeTicker(symbol);

      try {
        const raw = await this.chart(toYahooSymbol(ticker, market), {
          interval: '1d',
          range: '1d',
        });

        results.push(this.toQuote(raw, ticker));
      } catch (error) {
        lastError = error;
      }
    }

    if (results.length === 0 && lastError) {
      throw lastError;
    }

    return results;
  }

  // Dividends and splits (2 years) from one chart call. No payment date, no JCP/dividend distinction and no bonus.
  async getEvents(symbol: string, market: YahooMarket): Promise<MarketEvents> {
    const ticker = normalizeTicker(symbol);
    const raw = await this.chart(toYahooSymbol(ticker, market), {
      events: 'div,split',
      interval: '1mo',
      range: '2y',
    });
    const currency = raw.meta?.currency ?? (market === 'B3' ? 'BRL' : 'USD');
    const income: IncomeEventResult[] = Object.values(raw.events?.dividends ?? {}).flatMap(
      (row) => {
        const exDate = day(row.date);

        return exDate && typeof row.amount === 'number' && row.amount > 0
          ? [
              {
                amountPerUnit: String(row.amount),
                currency,
                exDate,
                paymentDate: null,
                ticker,
                type: 'DIVIDEND' as const,
              },
            ]
          : [];
      },
    );
    const corporate: CorporateEventResult[] = Object.values(raw.events?.splits ?? {}).flatMap(
      (row) => {
        const effective = day(row.date);
        const { denominator, numerator } = row;

        if (!effective || !numerator || !denominator || numerator <= 0 || denominator <= 0) {
          return [];
        }
        if (numerator === denominator) {
          return [];
        }

        return [
          {
            currency,
            ratioFrom: String(denominator),
            ratioTo: String(numerator),
            recordDate: dayBefore(effective),
            ticker,
            type: numerator > denominator ? ('SPLIT' as const) : ('REVERSE_SPLIT' as const),
          },
        ];
      },
    );

    return { corporate, income };
  }

  // Search endpoint, then one chart call per match (price is not in the search answer).
  async search(query: string, market: YahooMarket): Promise<TickerSearchResult> {
    await this.throttle.wait();

    let rawSearch: RawSearch;

    try {
      const { data } = await trackedCall('YAHOO', async () =>
        axios.get<RawSearch>(`${YAHOO_API}/v1/finance/search`, {
          headers: { 'User-Agent': USER_AGENT },
          params: { newsCount: 0, q: query.trim().slice(0, 20), quotesCount: 20 },
          timeout: TIMEOUT_MS,
        }),
      );

      rawSearch = data;
    } catch (error) {
      throw toSourceError(error);
    }

    const matches = (rawSearch.quotes ?? [])
      .filter((item) => typeof item.symbol === 'string')
      .filter((item) =>
        market === 'B3' ? /\.SA$/i.test(item.symbol as string) : !/\./.test(item.symbol as string),
      )
      .slice(0, MAX_SEARCH_RESULTS);
    const kinds: Record<string, B3TickerKind> = {};
    const results: QuoteResult[] = [];

    for (const item of matches) {
      const ticker = fromYahooSymbol(item.symbol as string, market);

      try {
        const quote = await this.getQuotes([ticker], market);

        if (quote[0]) {
          results.push({ ...quote[0], name: item.longname ?? item.shortname ?? quote[0].name });
          kinds[ticker] = kindOf(item);
        }
      } catch {
        // a match without a price is left out
      }
    }

    return { kinds, results };
  }
}
