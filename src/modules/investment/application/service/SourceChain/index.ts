import { Inject, Injectable } from '@nestjs/common';

import {
  MarketDataCaller,
  MarketDataKind,
  MarketDataMarket,
  MarketDataProvider,
} from '@investment/domain/enum/MarketData';
import { IMarketDataRepository } from '@investment/domain/repository';
import { chainFor } from '@investment/domain/service/SourceChains';
import { withCallReporter } from '@shared/infra/quotes/call-reporter';
import { QuoteSourceUnavailableError } from '@shared/infra/quotes/types';

import { MarketDataGate, MarketDataSession } from '../MarketDataGate';

export interface ChainFound<T> {
  provider: MarketDataProvider;
  value: T;
}
export interface ChainRequest<T> {
  caller: MarketDataCaller;
  // Asks ONE provider for the tickers; returns what it has (absent tickers are simply not in the map).
  fetch: (provider: MarketDataProvider, tickers: string[]) => Promise<Map<string, T>>;
  kind: MarketDataKind;
  market: MarketDataMarket;
  // Reuse a session already opened by the caller (one usage read for several chains).
  session?: MarketDataSession;
  tickers: string[];
}
export interface ChainResult<T> {
  // Tickers every provider that was tried failed on (a thrown error), as opposed to "answered without it".
  failed: string[];
  found: Map<string, ChainFound<T>>;
  // Tickers no provider returned: they keep their old data and their old fetch time.
  missing: string[];
}
export interface SingleRequest<T> {
  caller: MarketDataCaller;
  fetch: (provider: MarketDataProvider) => Promise<T>;
  kind: MarketDataKind;
  market: MarketDataMarket;
  session?: MarketDataSession;
}

// Spec 132 FR 4: a request goes through the chain per ticker: the first provider gets every ticker, the ones it did
// not return (missing, failed, or the provider stopped mid-list) go to the next provider in the same run.
@Injectable()
export class SourceChain {
  constructor(
    private readonly gate: MarketDataGate,
    @Inject('IMarketDataRepository') private readonly repository: IMarketDataRepository,
  ) {}

  async run<T>(request: ChainRequest<T>): Promise<ChainResult<T>> {
    const session = request.session ?? (await this.gate.open(request.caller));
    const found = new Map<string, ChainFound<T>>();
    const failed = new Set<string>();
    let remaining = [...request.tickers];
    let lastProvider: MarketDataProvider | undefined;

    for (const provider of chainFor(request.kind, request.market)) {
      if (remaining.length === 0) {
        break;
      }
      if (!session.isAllowed(provider)) {
        continue;
      }

      try {
        const answer = await this.call(session, async () => request.fetch(provider, remaining));

        for (const ticker of remaining) {
          const value = answer.get(ticker);

          if (value !== undefined) {
            found.set(ticker, { provider, value });
            failed.delete(ticker);
            lastProvider = provider;
          }
        }
      } catch {
        remaining.forEach((ticker) => failed.add(ticker));
      }

      remaining = remaining.filter((ticker) => !found.has(ticker));
    }

    if (lastProvider) {
      await this.repository.saveAnswer({
        answeredAt: session.now,
        kind: request.kind,
        market: request.market,
        provider: lastProvider,
      });
    }

    return {
      failed: [...failed].filter((ticker) => !found.has(ticker)),
      found,
      missing: remaining,
    };
  }

  // One answer for the whole request (search, validation, FX): the first provider that answers wins; when none
  // does, the last error is thrown (or "unavailable" when every provider was skipped).
  async runOne<T>(request: SingleRequest<T>): Promise<ChainFound<T>> {
    const session = request.session ?? (await this.gate.open(request.caller));
    let lastError: unknown = new QuoteSourceUnavailableError(request.kind);

    for (const provider of chainFor(request.kind, request.market)) {
      if (!session.isAllowed(provider)) {
        continue;
      }

      try {
        const value = await this.call(session, async () => request.fetch(provider));

        await this.repository.saveAnswer({
          answeredAt: session.now,
          kind: request.kind,
          market: request.market,
          provider,
        });

        return { provider, value };
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError;
  }

  // A call on ONE fixed provider (history backfill, kinds, status test): honours env, circuit and quota for the
  // caller; `undefined` when the provider is not allowed right now.
  async callProvider<T>(
    provider: MarketDataProvider,
    caller: MarketDataCaller,
    fn: () => Promise<T>,
  ): Promise<T | undefined> {
    const session = await this.gate.open(caller);

    if (!session.isAllowed(provider)) {
      return undefined;
    }

    return this.call(session, fn);
  }

  // Runs one provider call with a reporter bound to its async context; the reports are persisted before returning.
  private async call<R>(session: MarketDataSession, fn: () => Promise<R>): Promise<R> {
    const pending: Promise<void>[] = [];

    try {
      return await withCallReporter((report) => {
        pending.push(session.report(report.provider, report.errorCode));
      }, fn);
    } finally {
      await Promise.all(pending);
    }
  }
}
