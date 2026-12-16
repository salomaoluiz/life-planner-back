import { Inject } from '@nestjs/common';

import { FindTripRowsInput } from '@finance/application/dto/TripLink';
import { toBrl, toDetailRow } from '@finance/application/service/TripDetailRow';
import { findTripProjections } from '@finance/application/service/TripProjections';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import {
  TripBudgetDatedSum,
  TripBudgetRows,
  TripBudgetRowSum,
  TripDetailRow,
} from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import { IFinanceTripRepository } from '@finance/domain/repository';
import {
  FxNeed,
  fxNeedsOf,
  isOutsideTotal,
  walletRateOf,
} from '@finance/domain/service/TripTotals';
import { UseCaseWithParams } from '@shared/application/use-case/types';

// Spec 146 FR 9, 10: spent (estimated rows included), estimated and planned per category in BRL, the same rows and the
// same conversion as the 144/145 totals. ONE read of the rows, the projections and ONE batched rate read, only when a
// row is in another currency. The trip was authorized by the caller.
export class GetTripBudgetRowsUseCase implements UseCaseWithParams<
  FindTripRowsInput,
  TripBudgetRows
> {
  constructor(
    @Inject('IFinanceTripRepository')
    private readonly tripRepository: IFinanceTripRepository,
    @Inject(GetProjectionsUseCase)
    private readonly getProjectionsUseCase: GetProjectionsUseCase,
  ) {}

  async execute(params: FindTripRowsInput): Promise<TripBudgetRows> {
    const rows = (await this.tripRepository.findRows(params.trip.id)).filter(
      (row) => !isOutsideTotal(row, params.wallet),
    );
    const projections = await findTripProjections(this.getProjectionsUseCase, params);
    const needs = new Map<string, FxNeed>();

    for (const need of fxNeedsOf(rows, params.wallet)) {
      needs.set(`${need.currency}|${need.date}`, need);
    }
    // Planned amounts in another currency use the latest rate on or before today.
    for (const item of [...rows.filter((row) => row.projected), ...projections]) {
      if (item.currency !== 'BRL') {
        needs.set(`${item.currency}|${params.today}`, {
          currency: item.currency,
          date: params.today,
        });
      }
    }

    const found =
      needs.size > 0 && params.resolveRates ? await params.resolveRates([...needs.values()]) : [];
    const rates = new Map(found.map((entry) => [`${entry.currency}|${entry.date}`, entry.rate]));
    const sums = new Map<string, TripBudgetRowSum>();
    const dated = new Map<string, TripBudgetDatedSum>();
    const detail: TripDetailRow[] = [];
    let approxMissing = 0;

    function add(
      categoryId: string,
      system: boolean,
      figures: Pick<TripBudgetRowSum, 'estimated' | 'planned' | 'spent'>,
    ): void {
      const key = `${categoryId}|${system}`;
      const sum = sums.get(key) ?? { categoryId, estimated: 0, planned: 0, spent: 0, system };

      sum.estimated += figures.estimated;
      sum.planned += figures.planned;
      sum.spent += figures.spent;
      sums.set(key, sum);
    }

    for (const row of rows) {
      const sign = row.type === TransactionType.EXPENSE ? 1 : -1;
      const rate = row.projected
        ? (rates.get(`${row.currency}|${params.today}`) ?? null)
        : (walletRateOf(row, params.wallet) ??
          row.local?.fxRate ??
          rates.get(`${row.currency}|${row.date}`) ??
          null);
      const brl = toBrl(row.value, row.currency, rate);

      if (brl === null) {
        approxMissing += 1;
        continue;
      }

      add(row.categoryId, row.systemKey !== null, {
        estimated: row.amountEstimated && !row.projected ? sign * brl : 0,
        planned: row.projected ? sign * brl : 0,
        spent: row.projected ? 0 : sign * brl,
      });

      if (params.detail && !row.projected) {
        detail.push(toDetailRow(row, brl));
      }

      if (params.byDate && !row.projected) {
        const system = row.systemKey !== null;
        const key = `${row.categoryId}|${system}|${row.date}`;
        const entry = dated.get(key) ?? {
          categoryId: row.categoryId,
          date: row.date,
          spent: 0,
          system,
        };

        entry.spent += sign * brl;
        dated.set(key, entry);
      }
    }

    for (const item of projections) {
      const sign = item.type === TransactionType.EXPENSE ? 1 : -1;
      const brl = toBrl(
        item.value,
        item.currency,
        rates.get(`${item.currency}|${params.today}`) ?? null,
      );

      if (brl === null) {
        approxMissing += 1;
        continue;
      }

      add(item.category.id, false, { estimated: 0, planned: sign * brl, spent: 0 });
    }

    return {
      approxMissing,
      ...(params.byDate ? { dated: [...dated.values()] } : {}),
      ...(params.detail ? { detail } : {}),
      sums: [...sums.values()],
    };
  }
}
