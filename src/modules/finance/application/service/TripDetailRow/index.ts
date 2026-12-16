import { FxRateEntry } from '@finance/application/dto/TripLink';
import { TripDetailRow, TripRow, TripWalletValuation } from '@finance/domain/entity/TripLink';
import { TransactionType } from '@finance/domain/enum';
import { computeValue } from '@finance/domain/service/LocalAmount';
import {
  FxNeed,
  fxNeedsOf,
  isOutsideTotal,
  walletRateOf,
} from '@finance/domain/service/TripTotals';

export function signOf(row: Pick<TripRow, 'type'>): -1 | 1 {
  return row.type === TransactionType.EXPENSE ? 1 : -1;
}
export function toBrl(value: number, currency: string, rate: null | string): null | number {
  if (currency === 'BRL') {
    return value;
  }

  return rate === null ? null : computeValue(value, rate, currency);
}
// Spec 148 FR 3: the effective rows (planned and transfer sides out) as the report reads them.
export function effectiveNeeds(rows: TripRow[], wallet?: TripWalletValuation): FxNeed[] {
  return fxNeedsOf(
    rows.filter((row) => !isOutsideTotal(row, wallet) && !row.projected),
    wallet,
  );
}
export function rateMap(found: FxRateEntry[]): Map<string, string> {
  return new Map(found.map((entry) => [`${entry.currency}|${entry.date}`, entry.rate]));
}
export function toDetailRow(row: TripRow, brl: number): TripDetailRow {
  const sign = signOf(row);

  return {
    brl: sign * brl,
    categoryId: row.categoryId || null,
    currency: row.currency,
    date: row.date,
    original: sign * row.value,
    owner: row.owner,
    ownerId: row.ownerId,
    system: row.systemKey !== null,
  };
}
// The effective detail rows of one trip; rows without a rate are counted, not returned.
export function detailRowsOf(
  rows: TripRow[],
  rates: Map<string, string>,
  wallet?: TripWalletValuation,
): { approxMissing: number; detail: TripDetailRow[] } {
  const detail: TripDetailRow[] = [];
  let approxMissing = 0;

  for (const row of rows) {
    if (isOutsideTotal(row, wallet) || row.projected) {
      continue;
    }

    const brl = toBrl(
      row.value,
      row.currency,
      walletRateOf(row, wallet) ??
        row.local?.fxRate ??
        rates.get(`${row.currency}|${row.date}`) ??
        null,
    );

    if (brl === null) {
      approxMissing += 1;
      continue;
    }

    detail.push(toDetailRow(row, brl));
  }

  return { approxMissing, detail };
}
