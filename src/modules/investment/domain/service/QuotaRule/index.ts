import { MarketDataCaller } from '@investment/domain/enum/MarketData';

export interface QuotaInput {
  caller: MarketDataCaller;
  calls: number;
  limit: null | number;
  sharePercent: number;
}

// Spec 132 FR 10: jobs stop at `limit x share / 100`; user actions go up to the limit; no limit means no rule.
export type QuotaState = 'EXHAUSTED' | 'OK' | 'RESERVED';

export function isQuotaOpen({ caller, calls, limit, sharePercent }: QuotaInput): boolean {
  if (limit === null) {
    return true;
  }

  return caller === 'JOB' ? calls < (limit * sharePercent) / 100 : calls < limit;
}
export function quotaState(input: Omit<QuotaInput, 'caller'>): QuotaState {
  if (!isQuotaOpen({ ...input, caller: 'USER' })) {
    return 'EXHAUSTED';
  }

  return isQuotaOpen({ ...input, caller: 'JOB' }) ? 'OK' : 'RESERVED';
}
