import { Injectable } from '@nestjs/common';

import {
  InvestmentEventFetch,
  MarketDataAnswer,
  MarketDataCloseOutcome,
  MarketDataUsage,
  Prisma,
} from '@db/client';
import { IMarketDataDatasource } from '@investment/data/repository/datasource/IMarketDataDatasource';
import { RecordCallInput } from '@investment/domain/entity/MarketDataEntity';
import { Database } from '@shared/infra/db/Database';

const FAILURES_TO_OPEN = 3;

type Key = { market: string; ticker: string };

@Injectable()
export class MarketDataDatasource implements IMarketDataDatasource {
  constructor(private readonly db: Database) {}

  async findAnswers(): Promise<MarketDataAnswer[]> {
    return this.db.client.marketDataAnswer.findMany();
  }

  async findCloseOutcomes(limit: number): Promise<MarketDataCloseOutcome[]> {
    return this.db.client.$queryRaw<MarketDataCloseOutcome[]>(Prisma.sql`
      SELECT market, date, missing FROM (
        SELECT market, date, missing,
               row_number() OVER (PARTITION BY market ORDER BY date DESC) AS position
        FROM market_data_close_outcomes
      ) ranked
      WHERE position <= ${limit}
      ORDER BY date DESC
    `);
  }

  async findEventFetches(keys: Key[]): Promise<InvestmentEventFetch[]> {
    if (keys.length === 0) {
      return [];
    }

    return this.db.client.investmentEventFetch.findMany({
      where: {
        OR: keys.map((key) => ({
          market: key.market as InvestmentEventFetch['market'],
          ticker: key.ticker,
        })),
      },
    });
  }

  async findUsage(month: string): Promise<MarketDataUsage[]> {
    return this.db.client.marketDataUsage.findMany({ where: { month } });
  }

  async markEventErrors(keys: Key[], at: Date): Promise<void> {
    await this.writeFetches(keys, at, 'last_error_at');
  }

  async markEventsFetched(keys: Key[], at: Date): Promise<void> {
    await this.writeFetches(keys, at, 'fetched_at');
  }

  // One statement per call (spec 132 FR 9), outside any business transaction. The circuit opens on a limit answer
  // or on the third consecutive failure; a success closes it.
  async recordCall(input: RecordCallInput): Promise<void> {
    const ok = input.errorCode === undefined;
    const openUntil = new Date(input.at.getTime() + input.circuitMinutes * 60_000);

    await this.db.client.$executeRaw(Prisma.sql`
      INSERT INTO market_data_usage
        (provider, month, calls, consecutive_failures, last_success_at, last_error_at, last_error, circuit_open_until)
      VALUES (
        ${input.provider}, ${input.month}, 1, ${ok ? 0 : 1},
        ${ok ? input.at : null}, ${ok ? null : input.at}, ${input.errorCode ?? null},
        ${!ok && input.limitReached ? openUntil : null}
      )
      ON CONFLICT (provider, month) DO UPDATE SET
        calls = market_data_usage.calls + 1,
        consecutive_failures = CASE WHEN ${ok} THEN 0 ELSE market_data_usage.consecutive_failures + 1 END,
        last_success_at = CASE WHEN ${ok} THEN ${input.at}::timestamptz ELSE market_data_usage.last_success_at END,
        last_error_at = CASE WHEN ${ok} THEN market_data_usage.last_error_at ELSE ${input.at}::timestamptz END,
        last_error = CASE WHEN ${ok} THEN market_data_usage.last_error ELSE ${input.errorCode ?? null} END,
        circuit_open_until = CASE
          WHEN ${ok} THEN NULL
          WHEN ${input.limitReached ?? false}
            OR market_data_usage.consecutive_failures + 1 >= ${FAILURES_TO_OPEN} THEN ${openUntil}::timestamptz
          ELSE market_data_usage.circuit_open_until
        END
    `);
  }

  async saveAnswer(row: {
    answeredAt: Date;
    kind: string;
    market: string;
    provider: string;
  }): Promise<void> {
    await this.db.client.marketDataAnswer.upsert({
      create: {
        answered_at: row.answeredAt,
        kind: row.kind,
        market: row.market,
        provider: row.provider,
      },
      update: { answered_at: row.answeredAt, provider: row.provider },
      where: { kind_market: { kind: row.kind, market: row.market } },
    });
  }

  async saveCloseOutcome(row: { date: Date; market: string; missing: number }): Promise<void> {
    const market = row.market as MarketDataCloseOutcome['market'];

    await this.db.client.marketDataCloseOutcome.upsert({
      create: { date: row.date, market, missing: row.missing },
      update: { missing: row.missing },
      where: { market_date: { date: row.date, market } },
    });
  }

  private async writeFetches(
    keys: Key[],
    at: Date,
    column: 'fetched_at' | 'last_error_at',
  ): Promise<void> {
    for (const key of keys) {
      const market = key.market as InvestmentEventFetch['market'];

      await this.db.client.investmentEventFetch.upsert({
        create: { [column]: at, market, ticker: key.ticker },
        update: { [column]: at },
        where: { market_ticker: { market, ticker: key.ticker } },
      });
    }
  }
}
