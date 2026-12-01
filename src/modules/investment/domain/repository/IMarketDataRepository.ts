import {
  CloseOutcome,
  EventFetch,
  MarketDataAnswer,
  ProviderUsage,
  RecordCallInput,
} from '@investment/domain/entity/MarketDataEntity';
import { QuoteKey } from '@investment/domain/repository/IQuoteRepository';

export type IMarketDataRepository = {
  findAnswers(): Promise<MarketDataAnswer[]>;
  // Latest outcomes (most recent date first), at most `limit` per market.
  findCloseOutcomes(limit: number): Promise<CloseOutcome[]>;
  findEventFetches(keys: QuoteKey[]): Promise<EventFetch[]>;
  findUsage(month: string): Promise<ProviderUsage[]>;
  markEventErrors(keys: QuoteKey[], at: Date): Promise<void>;
  markEventsFetched(keys: QuoteKey[], at: Date): Promise<void>;
  // ONE `INSERT ... ON CONFLICT DO UPDATE` per HTTP call: counter, last success/error, failures and circuit.
  recordCall(input: RecordCallInput): Promise<void>;
  saveAnswer(answer: MarketDataAnswer): Promise<void>;
  saveCloseOutcome(outcome: CloseOutcome): Promise<void>;
};
