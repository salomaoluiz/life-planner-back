// Market data sources (spec 104). Prices are decimal strings so nothing passes through floats.
// Spec 111: the instrument kind of a B3 ticker, as the source tells it.
export type B3TickerKind = 'BDR' | 'ETF' | 'FIAGRO' | 'REIT' | 'STOCK' | 'UNKNOWN';
export type CorporateEventKind = 'BONUS' | 'REVERSE_SPLIT' | 'SPLIT';
export interface DailyClose {
  close: string;
  date: string;
}
export interface FxQuote {
  quotedAt: Date;
  rate: string;
  source: 'AWESOMEAPI' | 'BRAPI' | 'PTAX';
}
// Spec 108: an announced split, reverse split or bonus; ratios and percent are decimal strings, `recordDate` is
// the data-com (`YYYY-MM-DD`).
export interface CorporateEventResult {
  bonusPercent?: string;
  bonusUnitCost?: string;
  currency: string;
  ratioFrom?: string;
  ratioTo?: string;
  recordDate: string;
  ticker: string;
  type: CorporateEventKind;
}
export type IncomeEventType = 'DIVIDEND' | 'INTEREST' | 'JCP' | 'OTHER' | 'YIELD';
// Spec 107: an announced income; `amountPerUnit` is gross, a decimal string; dates are `YYYY-MM-DD`.
// Spec 132: income and corporate events of one ticker out of ONE provider call.
export interface MarketEvents {
  corporate: CorporateEventResult[];
  income: IncomeEventResult[];
}
// Spec 132: ticker search with the instrument kind of each match, from one call.
export interface IYahooQuotes {
  getEvents(symbol: string, market: YahooMarket): Promise<MarketEvents>;
  getQuotes(symbols: string[], market: YahooMarket): Promise<QuoteResult[]>;
  search(query: string, market: YahooMarket): Promise<TickerSearchResult>;
}
export interface TickerListing {
  kind: B3TickerKind;
  sector: null | string;
}
export interface TickerSearchResult {
  kinds: Record<string, B3TickerKind>;
  results: QuoteResult[];
}
export type YahooMarket = 'B3' | 'US';
// B3 public provisions (cash and stock dividends); one call covers every ticker of an issuer.
export interface IB3Events {
  getEvents(symbol: string): Promise<MarketEvents>;
}
export interface IBrapiQuotes {
  // Income and corporate events from the same `/quote/X?dividends=true` response (one call).
  getEvents(symbol: string): Promise<MarketEvents>;
  // One `/quote/list?search=` call: quotes and kinds of every match.
  searchWithKinds(query: string): Promise<TickerSearchResult>;
  // Announced splits, reverse splits and bonus shares of one B3 symbol (spec 108).
  getCorporateEvents(symbol: string): Promise<CorporateEventResult[]>;
  // Daily closes of one B3 symbol; `range` is a brapi range such as `3mo`.
  getDailyHistory(symbol: string, range: string): Promise<DailyClose[]>;
  // Announced dividends, JCP and yields of one B3 symbol (spec 107).
  getIncomeEvents(symbol: string): Promise<IncomeEventResult[]>;
  // Kinds of the B3 symbols that match `query` (spec 111); rejects when the source fails.
  getKinds(query: string): Promise<Record<string, B3TickerKind>>;
  // Spec 170: kinds and brapi sectors of the matches from the same one call; rejects when the source fails.
  getListings(query: string): Promise<Record<string, TickerListing>>;
  getQuotes(symbols: string[]): Promise<QuoteResult[]>;
  search(query: string): Promise<QuoteResult[]>;
}
export interface IFinnhubQuotes {
  getEvents(symbol: string): Promise<MarketEvents>;
  // Announced splits of one US symbol; `[]` when the plan has no splits endpoint (spec 108).
  getCorporateEvents(symbol: string): Promise<CorporateEventResult[]>;
  // Announced dividends of one US symbol; `[]` when the plan has no dividends endpoint (spec 107).
  getIncomeEvents(symbol: string): Promise<IncomeEventResult[]>;
  getQuotes(symbols: string[]): Promise<QuoteResult[]>;
  search(query: string): Promise<QuoteResult[]>;
}
// fix-8: a dividend of the NASDAQ public page; dates are `YYYY-MM-DD`, `paymentDate` is null while undeclared.
export interface IFxRates {
  // Spec 145: `<CURRENCY>-BRL` for a calendar day (`YYYY-MM-DD`): the live quote for today or later, the daily history before.
  getDailyRate(currency: string, date: string): Promise<FxQuote>;
  getUsdBrl(): Promise<FxQuote>;
}
export interface INasdaqQuotes {
  getDividends(symbol: string): Promise<NasdaqDividend[]>;
}
export interface IncomeEventResult {
  amountPerUnit: string;
  currency: string;
  exDate: string;
  paymentDate: null | string;
  ticker: string;
  type: IncomeEventType;
}
export interface IPtaxRates {
  // Spec 145: PTAX of the day, or of the last business day before it, for any BCB currency.
  getDailyRate(currency: string, date: string): Promise<FxQuote>;
  getUsdBrl(): Promise<FxQuote>;
}
export interface NasdaqDividend {
  amountPerUnit: string;
  currency: string;
  exDate: string;
  paymentDate: null | string;
}
export interface QuoteResult {
  changePercent: null | string;
  dayHigh: null | string;
  dayLow: null | string;
  logoUrl: null | string;
  name: null | string;
  previousClose: null | string;
  price: string;
  quotedAt: Date;
  ticker: string;
}

// Short code of a provider failure (`market_data_usage.last_error`, no URL, no token).
export function errorCodeOf(error: unknown): string {
  if (error instanceof QuoteSourceNoDataError) {
    return 'NO_DATA';
  }
  if (error instanceof QuoteSourceLimitError) {
    if (/timed out/.test(error.message)) {
      return 'TIMEOUT';
    }

    return /answered 5\d\d/.test(error.message) ? 'HTTP_5XX' : 'LIMIT';
  }

  return 'ERROR';
}

// A source that answers 429, a quota error, 5xx or times out: the job stops calling it for the run.
export class QuoteSourceLimitError extends Error {}
// A source answered, but with nothing usable (empty, unknown issuer, price rejected by the sanity rule).
export class QuoteSourceNoDataError extends Error {}
// A source without its token: its market behaves as "no quote".
export class QuoteSourceUnavailableError extends Error {
  constructor(source: string) {
    super(`Quote source ${source} is not configured`);
  }
}

const TICKER_PATTERN = /^[A-Z0-9.-]{1,12}$/;

// Tickers reach URLs: upper-cased and checked first (spec 104 section 11).
export function normalizeTicker(value: string): string {
  const ticker = value.trim().toUpperCase();

  if (!TICKER_PATTERN.test(ticker)) {
    throw new Error('Invalid ticker');
  }

  return ticker;
}

// Maps an axios-like failure to the error classes above.
export function toSourceError(error: unknown): Error {
  const status = (error as { response?: { status?: number } })?.response?.status;
  const code = (error as { code?: string })?.code;

  if (status === 429 || status === 402 || (status !== undefined && status >= 500)) {
    return new QuoteSourceLimitError(`Quote source answered ${status}`);
  }
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || status === undefined) {
    return new QuoteSourceLimitError('Quote source timed out');
  }

  return error instanceof Error ? error : new Error('Quote source failed');
}
