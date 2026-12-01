import {
  InvestmentEventFetch,
  MarketDataAnswer,
  MarketDataCloseOutcome,
  MarketDataUsage,
} from '@db/client';
import { RecordCallInput } from '@investment/domain/entity/MarketDataEntity';

export type IMarketDataDatasource = {
  findAnswers(): Promise<MarketDataAnswer[]>;
  findCloseOutcomes(limit: number): Promise<MarketDataCloseOutcome[]>;
  findEventFetches(keys: { market: string; ticker: string }[]): Promise<InvestmentEventFetch[]>;
  findUsage(month: string): Promise<MarketDataUsage[]>;
  markEventErrors(keys: { market: string; ticker: string }[], at: Date): Promise<void>;
  markEventsFetched(keys: { market: string; ticker: string }[], at: Date): Promise<void>;
  recordCall(input: RecordCallInput): Promise<void>;
  saveAnswer(row: {
    answeredAt: Date;
    kind: string;
    market: string;
    provider: string;
  }): Promise<void>;
  saveCloseOutcome(row: { date: Date; market: string; missing: number }): Promise<void>;
};
