import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';

import { AccessibleOwnersSchema } from '@investment/application/dto/InvestmentCommon';
import { limitOf, monthOf } from '@investment/application/service/MarketDataGate';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { MarketDataProvider } from '@investment/domain/enum/MarketData';
import { IInvestmentRepository, IMarketDataRepository } from '@investment/domain/repository';
import { isQuotaOpen } from '@investment/domain/service/QuotaRule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { validate } from '@shared/infra/validation';

const MarketDataNoticesSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type GetMarketDataNoticesInput = z.input<typeof MarketDataNoticesSchema>;
export interface MarketDataNotice {
  count?: number;
  percent?: number;
  reason: 'BRAPI_EXHAUSTED' | 'BRAPI_RESERVED' | 'CLOSE_MISSING';
  resetsOn?: string;
  // Part of the dedupe key: one notice per reason, month (quota) or date and market (close run).
  sourceId: string;
}
export interface MarketDataNotices {
  // The readable owners that hold at least one active asset with a ticker (FR 4), as `OWNER:id`.
  investorOwners: { owner: string; ownerId: string }[];
  notices: MarketDataNotice[];
}

function nextMonthFirstDay(month: string): string {
  const [year, number] = month.split('-').map(Number);

  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, '0')}-01`;
}

// Spec 132 FR 21-22: the global reasons to warn an investor, read from the counters and the close outcomes; the
// notification tick turns them into notices. No new job.
@Injectable()
export class GetMarketDataNoticesUseCase implements UseCaseWithParams<
  GetMarketDataNoticesInput,
  MarketDataNotices
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investments: IInvestmentRepository,
    @Inject('IMarketDataRepository') private readonly marketData: IMarketDataRepository,
    private readonly env: EnvService,
  ) {}

  async execute(params: GetMarketDataNoticesInput): Promise<MarketDataNotices> {
    const input = validate(MarketDataNoticesSchema, params);
    const assets = await this.investments.findAssetsByOwners(
      input.accessibleOwners,
      InvestmentAssetStatus.ACTIVE,
    );
    const owners = new Map(
      assets
        .filter((asset) => asset.ticker !== null)
        .map((asset) => [
          `${asset.owner}:${asset.ownerId}`,
          { owner: asset.owner, ownerId: asset.ownerId },
        ]),
    );

    if (owners.size === 0) {
      return { investorOwners: [], notices: [] };
    }

    const month = monthOf(new Date(`${input.localDate}T12:00:00Z`));
    const [usage, outcomes] = await Promise.all([
      this.marketData.findUsage(month),
      this.marketData.findCloseOutcomes(1),
    ]);
    const notices: MarketDataNotice[] = [];
    const brapi = usage.find((row) => row.provider === MarketDataProvider.BRAPI);
    const limit = limitOf(this.env, MarketDataProvider.BRAPI);
    const sharePercent = this.env.brapiJobSharePercent;

    if (brapi && limit !== null) {
      const resetsOn = nextMonthFirstDay(month);

      if (!isQuotaOpen({ caller: 'USER', calls: brapi.calls, limit, sharePercent })) {
        notices.push({ reason: 'BRAPI_EXHAUSTED', resetsOn, sourceId: `BRAPI_EXHAUSTED:${month}` });
      } else if (!isQuotaOpen({ caller: 'JOB', calls: brapi.calls, limit, sharePercent })) {
        notices.push({
          percent: Math.floor((brapi.calls / limit) * 100),
          reason: 'BRAPI_RESERVED',
          resetsOn,
          sourceId: `BRAPI_RESERVED:${month}`,
        });
      }
    }

    // A close run of today (or of the last business day, still unanswered) that left tickers without a quote.
    const missing = outcomes.filter((row) => row.missing > 0 && row.date >= input.localDate);

    if (missing.length > 0) {
      notices.push({
        count: missing.reduce((sum, row) => sum + row.missing, 0),
        reason: 'CLOSE_MISSING',
        sourceId: `CLOSE_MISSING:${missing.map((row) => `${row.market}${row.date}`).join(',')}`,
      });
    }

    return { investorOwners: [...owners.values()], notices };
  }
}
