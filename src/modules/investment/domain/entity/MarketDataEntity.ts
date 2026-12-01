// Spec 132: usage counters, last answers and close outcomes of the market data providers (global, no owner).
export interface CloseOutcome {
  date: string;
  market: string;
  missing: number;
}
export interface EventFetch {
  fetchedAt: Date | null;
  market: string;
  ticker: string;
}
export interface MarketDataAnswer {
  answeredAt: Date;
  kind: string;
  market: string;
  provider: string;
}
export interface ProviderUsage {
  calls: number;
  circuitOpenUntil: Date | null;
  consecutiveFailures: number;
  lastError: null | string;
  lastErrorAt: Date | null;
  lastSuccessAt: Date | null;
  month: string;
  provider: string;
}
export interface RecordCallInput {
  at: Date;
  circuitMinutes: number;
  // Short code of the failure (`LIMIT`, `TIMEOUT`, ...); absent on success.
  errorCode?: string;
  // The provider told us its limit is over: the circuit opens at once.
  limitReached?: boolean;
  month: string;
  provider: string;
}
