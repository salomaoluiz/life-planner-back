import { Inject } from '@nestjs/common';

import { GetReviewsInput, GetReviewsSchema } from '@investment/application/dto/Review';
import { resolveOwner } from '@investment/application/service/AllocationAssets';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { toReviewNumbers } from '@investment/application/service/ReviewNumbers';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { ReviewEntity, ReviewSettings } from '@investment/domain/entity/ReviewEntity';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import {
  IIncomeRepository,
  IInvestmentRepository,
  IReviewRepository,
} from '@investment/domain/repository';
import {
  buildQueue,
  countAgenda,
  daysUntilDue,
  pickFeatured,
  ReviewAgendaItem,
  ReviewCounts,
  ReviewQueue,
} from '@investment/domain/service/ReviewDue';
import { dailyCapacity, windowDays } from '@investment/domain/service/ReviewSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface FeaturedReview {
  asset: { assetClass: string; currency: string; id: string; name: string; ticker: null | string };
  daysUntilDue: number;
  lastReview: null | ReviewEntity;
  nextReviewOn: string;
  now: {
    currentValueCents: number;
    portfolioBp: null | number;
    quantity: null | string;
    resultBp: null | number;
    score: null | number;
    unitPriceCents: null | number;
  };
  sinceLastReview: { incomesReceivedCents: number; operations: Record<string, number> } | null;
}
export interface ReviewsResult {
  agenda: { assetId: string; nextReviewOn: string }[];
  capacityPerDay: number;
  counts: ReviewCounts;
  featured: FeaturedReview | null;
  queue: ReviewQueue;
  quotes: { asOf: Date | null; stale: boolean };
  settings: { enabled: boolean; ownerId: string; windowMonths: number };
}

const INCOMES_LIMIT = 500;

export function emptyReviews(ownerId: string, settings: ReviewSettings): ReviewsResult {
  return {
    agenda: [],
    capacityPerDay: 1,
    counts: { dueToday: 0, neverReviewed: 0, overdue: 0, total: 0 },
    featured: null,
    queue: { overdue: [], today: [], upcoming: [] },
    quotes: { asOf: null, stale: false },
    settings: { enabled: settings.enabled, ownerId, windowMonths: settings.windowMonths },
  };
}

// Spec 141 FR 18-19: the "Reviews" section of ONE owner: featured asset, queue, agenda and counts. Stored quotes only,
// a fixed number of queries whatever the number of assets.
export class GetReviewsUseCase implements UseCaseWithParams<GetReviewsInput, ReviewsResult> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IReviewRepository') private readonly reviews: IReviewRepository,
    @Inject('IIncomeRepository') private readonly incomes: IIncomeRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  async execute(params: GetReviewsInput): Promise<ReviewsResult> {
    const input = validate(GetReviewsSchema, params);
    const owner = resolveOwner(input.accessibleOwners, input.ownerId);
    const settings = await this.reviews.findSettings(owner);

    if (!settings?.enabled) {
      return emptyReviews(owner.ownerId, settings ?? { enabled: false, windowMonths: 6 });
    }

    const [agenda, rows] = await Promise.all([
      this.reviews.findAgenda([owner]),
      this.investment.findAssetsByOwners([owner], InvestmentAssetStatus.ACTIVE),
    ]);
    const items: ReviewAgendaItem[] = agenda.flatMap((asset) =>
      asset.nextReviewOn ? [{ ...asset, nextReviewOn: asset.nextReviewOn }] : [],
    );
    const featuredItem = pickFeatured(items);
    const context = await this.quotes.load(rows);
    const numbers = toReviewNumbers(rows, context);

    return {
      agenda: items.map((item) => ({ assetId: item.assetId, nextReviewOn: item.nextReviewOn })),
      capacityPerDay: dailyCapacity(items.length, windowDays(input.today, settings.windowMonths)),
      counts: countAgenda(items, input.today),
      featured: featuredItem
        ? await this.featured(
            featuredItem,
            rows,
            numbers.assets,
            context.fx?.rate ?? null,
            input.today,
            owner,
          )
        : null,
      queue: buildQueue(items, input.today),
      quotes: numbers.quotes,
      settings: { enabled: true, ownerId: owner.ownerId, windowMonths: settings.windowMonths },
    };
  }

  // FR 18: the numbers today and what changed since the last review.
  private async featured(
    item: ReviewAgendaItem,
    rows: AssetListRow[],
    assets: ReturnType<typeof toReviewNumbers>['assets'],
    fxRate: null | string,
    today: string,
    owner: Pick<OwnerAccess, 'owner' | 'ownerId'>,
  ): Promise<FeaturedReview> {
    const numbers = assets.get(item.assetId);
    const lastReview = await this.reviews.findLastReview(item.assetId);
    const snapshot = numbers?.snapshot;

    return {
      asset: {
        assetClass: item.assetClass,
        currency: numbers?.currency ?? 'BRL',
        id: item.assetId,
        name: item.name,
        ticker: item.ticker,
      },
      daysUntilDue: daysUntilDue(item.nextReviewOn, today),
      lastReview: lastReview ?? null,
      nextReviewOn: item.nextReviewOn,
      now: {
        currentValueCents: snapshot?.currentValueCents ?? 0,
        portfolioBp: snapshot?.portfolioBp ?? null,
        quantity: snapshot?.quantity ?? null,
        resultBp: snapshot?.resultBp ?? null,
        score: snapshot?.score ?? null,
        unitPriceCents: snapshot?.unitPriceCents ?? null,
      },
      sinceLastReview: lastReview
        ? await this.since(lastReview.reviewedOn, item.assetId, rows, fxRate, owner)
        : null,
    };
  }

  private async since(
    reviewedOn: string,
    assetId: string,
    rows: AssetListRow[],
    fxRate: null | string,
    owner: Pick<OwnerAccess, 'owner' | 'ownerId'>,
  ): Promise<{ incomesReceivedCents: number; operations: Record<string, number> }> {
    const row = rows.find((candidate) => candidate.id === assetId);
    const operations: Record<string, number> = {};

    for (const operation of row?.operations ?? []) {
      if (operation.date > reviewedOn) {
        operations[operation.type] = (operations[operation.type] ?? 0) + 1;
      }
    }

    const received = await this.incomes.findIncomes({
      assetId,
      from: reviewedOn,
      limit: INCOMES_LIMIT,
      owners: [owner],
      status: 'RECEIVED',
    });
    const rate = row?.currency === 'USD' && fxRate ? Number(fxRate) : 1;

    return {
      incomesReceivedCents: Math.round(
        received.reduce((sum, income) => sum + income.netAmount, 0) * rate,
      ),
      operations,
    };
  }
}
