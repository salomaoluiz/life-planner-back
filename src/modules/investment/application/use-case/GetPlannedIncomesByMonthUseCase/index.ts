import { Inject } from '@nestjs/common';

import {
  GetPlannedIncomesByMonthInput,
  GetPlannedIncomesByMonthSchema,
  ReinvestmentMonthTotal,
} from '@investment/application/dto/Reinvestment';
import { convertToBrl } from '@investment/application/service/PortfolioValuation';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { GetIncomeSeriesProjectionsUseCase } from '@investment/application/use-case/GetIncomeSeriesProjectionsUseCase';
import { IIncomeRepository } from '@investment/domain/repository';
import { lastDayOfMonth } from '@investment/domain/service/IncomeSeriesSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { Decimal8 } from '@shared/infra/decimal';
import { validate } from '@shared/infra/validation';

// `GetFxRatesOnOrBeforeSchema` caps `needs` at 2000 pairs per call; this read needs one pair per currency.
interface PlannedAmount {
  cents: number;
  currency: string;
  month: string;
}

// Spec 172 FR 6: the planned incomes of an owner by month, for the monthly reinvestment of months that have no income
// received yet: (a) incomes not received, (b) income series occurrences, (c) pending suggestions (`quantity x
// amountPerUnit`, gross). Three reads in parallel (one query each) plus ONE FX batch when a foreign currency appears;
// an amount without a stored rate is skipped and counted in `missingFxCount`.
export class GetPlannedIncomesByMonthUseCase implements UseCaseWithParams<
  GetPlannedIncomesByMonthInput,
  ReinvestmentMonthTotal[]
> {
  constructor(
    @Inject('IIncomeRepository') private readonly incomes: IIncomeRepository,
    @Inject(GetIncomeSeriesProjectionsUseCase)
    private readonly projections: GetIncomeSeriesProjectionsUseCase,
    @Inject(GetFxRatesOnOrBeforeUseCase)
    private readonly fxRates: GetFxRatesOnOrBeforeUseCase,
  ) {}

  async execute(params: GetPlannedIncomesByMonthInput): Promise<ReinvestmentMonthTotal[]> {
    const input = validate(GetPlannedIncomesByMonthSchema, params);
    const months = [...new Set(input.months)].sort();
    const owner = { owner: input.owner, ownerId: input.ownerId };
    const [groups, estimates, projected] = await Promise.all([
      this.incomes.findPlannedIncomeGroups({ months, ...owner }),
      this.incomes.findPendingSuggestionEstimates({ months, ...owner }),
      this.projections.execute({
        accessibleOwners: [owner],
        from: `${months[0]}-01`,
        ownerIds: [input.ownerId],
        to: lastDayOfMonth(`${months[months.length - 1]}-01`),
        today: input.today,
      }),
    ]);
    const amounts: PlannedAmount[] = [
      ...groups.flatMap((group) =>
        Array.from({ length: group.count }, () => ({
          cents: group.netAmount,
          currency: group.currency,
          month: group.paymentDate.slice(0, 7),
        })),
      ),
      ...projected.map((income) => ({
        cents: income.netAmount,
        currency: income.currency,
        month: income.paymentDate.slice(0, 7),
      })),
      ...estimates.map((estimate) => ({
        cents: Decimal8.parse(estimate.quantity).mulToCents(Decimal8.parse(estimate.amountPerUnit)),
        currency: estimate.currency,
        month: estimate.paymentDate.slice(0, 7),
      })),
    ];
    const rates = await this.loadRates(amounts, input.today);
    const totals = new Map<string, ReinvestmentMonthTotal>(
      months.map((month) => [month, { missingFxCount: 0, month, totalCents: 0 }]),
    );

    for (const amount of amounts) {
      const total = totals.get(amount.month);

      if (!total) {
        continue;
      }
      if (amount.currency === 'BRL') {
        total.totalCents += amount.cents;
        continue;
      }

      const rate = rates.get(amount.currency);

      if (rate === undefined) {
        total.missingFxCount += 1;
        continue;
      }

      total.totalCents += convertToBrl(amount.cents, rate);
    }

    return months.map((month) => totals.get(month) as ReinvestmentMonthTotal);
  }

  // The latest stored rate of each foreign currency on or before today, in ONE batch.
  private async loadRates(amounts: PlannedAmount[], today: string): Promise<Map<string, string>> {
    const currencies = [
      ...new Set(amounts.map((amount) => amount.currency).filter((code) => code !== 'BRL')),
    ];

    if (currencies.length === 0) {
      return new Map();
    }

    const found = await this.fxRates.execute({
      needs: currencies.map((currency) => ({ currency, date: today })),
    });

    return new Map(found.map((rate) => [rate.currency, rate.rate]));
  }
}
