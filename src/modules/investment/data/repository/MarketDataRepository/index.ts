import { Inject, Injectable } from '@nestjs/common';

import { IMarketDataDatasource } from '@investment/data/repository/datasource/IMarketDataDatasource';
import {
  CloseOutcome,
  EventFetch,
  MarketDataAnswer,
  ProviderUsage,
  RecordCallInput,
} from '@investment/domain/entity/MarketDataEntity';
import { IMarketDataRepository, QuoteKey } from '@investment/domain/repository';

function toDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class MarketDataRepository implements IMarketDataRepository {
  constructor(
    @Inject('IMarketDataDatasource')
    private readonly datasource: IMarketDataDatasource,
  ) {}

  async findAnswers(): Promise<MarketDataAnswer[]> {
    const rows = await this.datasource.findAnswers();

    return rows.map((row) => ({
      answeredAt: row.answered_at,
      kind: row.kind,
      market: row.market,
      provider: row.provider,
    }));
  }

  async findCloseOutcomes(limit: number): Promise<CloseOutcome[]> {
    const rows = await this.datasource.findCloseOutcomes(limit);

    return rows.map((row) => ({ date: toDay(row.date), market: row.market, missing: row.missing }));
  }

  async findEventFetches(keys: QuoteKey[]): Promise<EventFetch[]> {
    const rows = await this.datasource.findEventFetches(keys);

    return rows.map((row) => ({
      fetchedAt: row.fetched_at,
      market: row.market,
      ticker: row.ticker,
    }));
  }

  async findUsage(month: string): Promise<ProviderUsage[]> {
    const rows = await this.datasource.findUsage(month);

    return rows.map((row) => ({
      calls: row.calls,
      circuitOpenUntil: row.circuit_open_until,
      consecutiveFailures: row.consecutive_failures,
      lastError: row.last_error,
      lastErrorAt: row.last_error_at,
      lastSuccessAt: row.last_success_at,
      month: row.month,
      provider: row.provider,
    }));
  }

  async markEventErrors(keys: QuoteKey[], at: Date): Promise<void> {
    await this.datasource.markEventErrors(keys, at);
  }

  async markEventsFetched(keys: QuoteKey[], at: Date): Promise<void> {
    await this.datasource.markEventsFetched(keys, at);
  }

  async recordCall(input: RecordCallInput): Promise<void> {
    await this.datasource.recordCall(input);
  }

  async saveAnswer(answer: MarketDataAnswer): Promise<void> {
    await this.datasource.saveAnswer(answer);
  }

  async saveCloseOutcome(outcome: CloseOutcome): Promise<void> {
    await this.datasource.saveCloseOutcome({
      date: new Date(`${outcome.date}T00:00:00.000Z`),
      market: outcome.market,
      missing: outcome.missing,
    });
  }
}
