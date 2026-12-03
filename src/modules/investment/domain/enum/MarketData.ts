// Spec 132: providers and kinds of market data. Values are stored in `market_data_usage` / `market_data_answers`.
export enum MarketDataKind {
  CORPORATE = 'CORPORATE',
  FX = 'FX',
  INCOME = 'INCOME',
  INCOME_PAYMENT_DATE = 'INCOME_PAYMENT_DATE',
  QUOTE_CLOSE = 'QUOTE_CLOSE',
  QUOTE_INTRADAY = 'QUOTE_INTRADAY',
  SEARCH = 'SEARCH',
  VALIDATION = 'VALIDATION',
}
export enum MarketDataProvider {
  AWESOMEAPI = 'AWESOMEAPI',
  B3 = 'B3',
  BRAPI = 'BRAPI',
  FINNHUB = 'FINNHUB',
  NASDAQ = 'NASDAQ',
  PTAX = 'PTAX',
  YAHOO = 'YAHOO',
}

export type MarketDataCaller = 'JOB' | 'USER';
export type MarketDataMarket = 'B3' | 'FX' | 'US';
