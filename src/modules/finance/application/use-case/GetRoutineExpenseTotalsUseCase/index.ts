import { Inject } from '@nestjs/common';

import { GetRoutineExpenseTotalsInput } from '@finance/application/dto/RoutineLink';
import { RoutineForeignRow, RoutineTotalsBucket } from '@finance/domain/entity/RoutineLink';
import { IFinanceRoutineRepository } from '@finance/domain/repository';
import { shiftMonth } from '@finance/domain/service/RoutineExpenseTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';

function lastDay(month: string): string {
  const [year, number] = month.split('-').map(Number);

  return `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`;
}

// Spec 187 FR 14-15: raw grouped buckets for the month and the 12 months ending at the current one (ONE statement).
// The API service applies the rates through `RoutineExpenseTotals.compose`, so one rates call serves finance and stock.
export class GetRoutineExpenseTotalsUseCase implements UseCaseWithParams<
  GetRoutineExpenseTotalsInput,
  { buckets: RoutineTotalsBucket[]; foreign: RoutineForeignRow[] }
> {
  constructor(
    @Inject('IFinanceRoutineRepository')
    private readonly routineRepository: IFinanceRoutineRepository,
  ) {}

  async execute(
    params: GetRoutineExpenseTotalsInput,
  ): Promise<{ buckets: RoutineTotalsBucket[]; foreign: RoutineForeignRow[] }> {
    const windowStart = shiftMonth(params.currentMonth, -11);
    const first = params.month < windowStart ? params.month : windowStart;

    return this.routineRepository.findTotals({
      from: `${first}-01`,
      routineId: params.routineId,
      to: lastDay(params.currentMonth),
      today: params.today,
    });
  }
}
