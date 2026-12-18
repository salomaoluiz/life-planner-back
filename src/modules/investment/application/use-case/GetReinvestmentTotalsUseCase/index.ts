import { Inject } from '@nestjs/common';

import {
  GetReinvestmentTotalsInput,
  GetReinvestmentTotalsSchema,
  ReinvestmentMonthTotal,
} from '@investment/application/dto/Reinvestment';
import { convertToBrl } from '@investment/application/service/PortfolioValuation';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { IIncomeRepository } from '@investment/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// `GetFxRatesOnOrBeforeSchema` caps `needs` at 2000 pairs per call.
const FX_BATCH = 2000;

// Spec 165 FR 11: received incomes (`investment_incomes.received = true`, every type, with or without a finance row)
// of the owner's assets in the requested months. One grouped query for all months plus one batched FX read for the
// foreign-currency groups; an income without a stored rate is skipped and counted in `missingFxCount`.
export class GetReinvestmentTotalsUseCase implements UseCaseWithParams<
  GetReinvestmentTotalsInput,
  ReinvestmentMonthTotal[]
> {
  constructor(
    @Inject('IIncomeRepository') private readonly incomes: IIncomeRepository,
    @Inject(GetFxRatesOnOrBeforeUseCase)
    private readonly fxRates: GetFxRatesOnOrBeforeUseCase,
  ) {}

  async execute(params: GetReinvestmentTotalsInput): Promise<ReinvestmentMonthTotal[]> {
    const input = validate(GetReinvestmentTotalsSchema, params);
    const months = [...new Set(input.months)].sort();
    const groups = await this.incomes.findReceivedIncomeGroups({
      months,
      owner: input.owner,
      ownerId: input.ownerId,
    });
    const requested = new Set(months);
    const totals = new Map<string, ReinvestmentMonthTotal>(
      months.map((month) => [month, { missingFxCount: 0, month, totalCents: 0 }]),
    );
    const needs = new Map<string, { currency: string; date: string }>();

    for (const group of groups) {
      const month = group.paymentDate.slice(0, 7);

      if (group.currency === 'BRL' || !requested.has(month)) {
        continue;
      }

      needs.set(`${group.currency}|${group.paymentDate}`, {
        currency: group.currency,
        date: group.paymentDate,
      });
    }

    const rates = await this.loadRates([...needs.values()]);

    for (const group of groups) {
      const month = group.paymentDate.slice(0, 7);
      const total = totals.get(month);

      if (!total) {
        continue;
      }
      if (group.currency === 'BRL') {
        total.totalCents += group.netAmount * group.count;
        continue;
      }

      const rate = rates.get(`${group.currency}|${group.paymentDate}`);

      if (rate === undefined) {
        total.missingFxCount += group.count;
        continue;
      }

      total.totalCents += convertToBrl(group.netAmount, rate) * group.count;
    }

    return months.map((month) => totals.get(month) as ReinvestmentMonthTotal);
  }

  private async loadRates(
    needs: { currency: string; date: string }[],
  ): Promise<Map<string, string>> {
    const rates = new Map<string, string>();

    for (let index = 0; index < needs.length; index += FX_BATCH) {
      const found = await this.fxRates.execute({ needs: needs.slice(index, index + FX_BATCH) });

      for (const rate of found) {
        rates.set(`${rate.currency}|${rate.date}`, rate.rate);
      }
    }

    return rates;
  }
}
