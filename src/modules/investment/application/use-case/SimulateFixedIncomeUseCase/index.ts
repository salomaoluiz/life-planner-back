import { Injectable } from '@nestjs/common';

import {
  SimulateFixedIncomeInput,
  SimulateFixedIncomeSchema,
} from '@investment/application/dto/FixedIncome';
import {
  fixedIncomeRefusal,
  MATURITY_BEFORE_FIRST_MESSAGE,
  toRateWrite,
} from '@investment/application/service/FixedIncomeRules';
import { IndexSeriesLoader } from '@investment/application/service/IndexSeriesLoader';
import { calculateTitle, Totals } from '@investment/domain/service/FixedIncomeCalculator';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface SimulateFixedIncomeResult {
  atMaturity: Totals;
  effectiveRate: string;
}

// Spec 105 FR 34: the estimate of a title that does not exist yet, with the same services and nothing written.
@Injectable()
export class SimulateFixedIncomeUseCase implements UseCaseWithParams<
  SimulateFixedIncomeInput,
  SimulateFixedIncomeResult
> {
  constructor(private readonly indexSeries: IndexSeriesLoader) {}

  async execute(params: SimulateFixedIncomeInput): Promise<SimulateFixedIncomeResult> {
    const input = validate(SimulateFixedIncomeSchema, params);

    if (input.maturityDate <= input.date) {
      throw fixedIncomeRefusal(
        'MATURITY_BEFORE_FIRST_CONTRIBUTION',
        MATURITY_BEFORE_FIRST_MESSAGE,
        {
          firstContribution: input.date,
        },
      );
    }

    const indexes = await this.indexSeries.load(input.date);
    const rate = toRateWrite(input.rate, input.date, indexes);
    const result = calculateTitle({
      adjustments: [],
      indexes,
      lots: [{ date: input.date, operationId: 'simulation', principal: input.amount }],
      on: input.maturityDate,
      rates: [
        {
          cdiPercent: rate.cdiPercent === null ? undefined : Number(rate.cdiPercent),
          effectiveRate: Number(rate.effectiveRate),
          mode: rate.mode,
          spread: rate.spread === null ? undefined : Number(rate.spread),
          startDate: input.date,
        },
      ],
      redemptions: [],
      terms: { maturityDate: input.maturityDate, taxExempt: input.taxExempt },
    });

    return { atMaturity: result.totals, effectiveRate: rate.effectiveRate };
  }
}
