import { Inject, Injectable } from '@nestjs/common';

import { IReinvestmentTotalsSource, ReinvestmentMonthTotal } from '@finance/domain/repository';
import { GetPlannedIncomesByMonthUseCase } from '@investment/application/use-case/GetPlannedIncomesByMonthUseCase';
import { GetReinvestmentTotalsUseCase } from '@investment/application/use-case/GetReinvestmentTotalsUseCase';

// Spec 165 FR 11: binds finance's totals port to the investment use case.
@Injectable()
export class InvestmentReinvestmentTotalsSource implements IReinvestmentTotalsSource {
  constructor(
    @Inject(GetReinvestmentTotalsUseCase)
    private readonly getTotalsUseCase: GetReinvestmentTotalsUseCase,
    @Inject(GetPlannedIncomesByMonthUseCase)
    private readonly getPlannedUseCase: GetPlannedIncomesByMonthUseCase,
  ) {}

  // Spec 172 FR 6: the planned side of the same port.
  async getPlannedTotals(params: {
    months: string[];
    owner: Parameters<IReinvestmentTotalsSource['getTotals']>[0]['owner'];
    ownerId: string;
    today: string;
  }): Promise<ReinvestmentMonthTotal[]> {
    return this.getPlannedUseCase.execute(params);
  }

  async getTotals(params: {
    months: string[];
    owner: Parameters<IReinvestmentTotalsSource['getTotals']>[0]['owner'];
    ownerId: string;
  }): Promise<ReinvestmentMonthTotal[]> {
    return this.getTotalsUseCase.execute(params);
  }
}
