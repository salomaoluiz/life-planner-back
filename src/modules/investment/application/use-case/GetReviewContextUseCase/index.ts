import { Inject, NotFoundException } from '@nestjs/common';

import { GetReviewContextInput, GetReviewContextSchema } from '@investment/application/dto/Review';
import { QuoteContextLoader } from '@investment/application/service/QuoteContext';
import { buildReviewContext, ReviewContext } from '@investment/application/service/ReviewContext';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';
import {
  IAllocationRepository,
  IIncomeRepository,
  IInvestmentRepository,
  IQuoteRepository,
} from '@investment/domain/repository';
import { addDays } from '@investment/domain/service/MarketDate';
import { marketOfClass } from '@investment/domain/service/QuoteResolver';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const LISTED: InvestmentAssetClass[] = [
  InvestmentAssetClass.BR_REIT,
  InvestmentAssetClass.BR_STOCK,
  InvestmentAssetClass.FOREIGN_STOCK,
];

// Spec 170 FR 16-21: the "Dados para responder" numbers of ONE asset, from stored data only (never an external call).
// The owner's active assets load once (spec 083 rule) and feed the 141 review numbers, the 139 allocation view and
// the largest positions; the extra reads (targets, settings, one history window, one grouped income sum) run together.
// An asset the caller cannot read, or that is not active, answers 404 (reviews only exist for active assets).
export class GetReviewContextUseCase implements UseCaseWithParams<
  GetReviewContextInput,
  ReviewContext
> {
  constructor(
    @Inject('IInvestmentRepository') private readonly investment: IInvestmentRepository,
    @Inject('IAllocationRepository') private readonly allocation: IAllocationRepository,
    @Inject('IIncomeRepository') private readonly incomes: IIncomeRepository,
    @Inject('IQuoteRepository') private readonly quoteRepository: IQuoteRepository,
    private readonly quotes: QuoteContextLoader,
  ) {}

  async execute(params: GetReviewContextInput): Promise<ReviewContext> {
    const input = validate(GetReviewContextSchema, params);
    const all = await this.investment.findAssetsByOwners(
      input.accessibleOwners,
      InvestmentAssetStatus.ACTIVE,
    );
    const target = all.find((row) => row.id === input.id);

    if (!target) {
      throw new NotFoundException();
    }

    const owner = { owner: target.owner, ownerId: target.ownerId };
    const rows = all.filter((row) => row.owner === owner.owner && row.ownerId === owner.ownerId);
    const twelveMonthsAgo = addDays(input.today, -365);
    const market = marketOfClass(target.assetClass);
    const listed = LISTED.includes(target.assetClass);
    const [context, targets, settings, incomes, history] = await Promise.all([
      this.quotes.load(rows),
      this.allocation.findTargets(owner),
      this.allocation.findSettings(owner),
      listed
        ? this.incomes.sumReceivedByAsset(target.id, addDays(twelveMonthsAgo, 1), input.today)
        : Promise.resolve(null),
      market && target.ticker
        ? this.quoteRepository.findHistoryBatch(
            [{ market, ticker: target.ticker }],
            twelveMonthsAgo,
            twelveMonthsAgo,
          )
        : Promise.resolve([]),
    ]);

    return buildReviewContext({
      history,
      incomes,
      quotes: context,
      rows,
      settings,
      targetId: target.id,
      targets,
      twelveMonthsAgo,
    });
  }
}
