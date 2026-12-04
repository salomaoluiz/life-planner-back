import { TripCurrencyTotal, TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';

const OUTSIDE_TOTAL: (null | SystemCategoryKey)[] = [
  SystemCategoryKey.TRANSFER_OUT,
  SystemCategoryKey.TRANSFER_IN,
];
const CURRENCY_ORDER = ['BRL'];

export function isOutsideTotal(row: Pick<TripRow, 'systemKey'>): boolean {
  return OUTSIDE_TOTAL.includes(row.systemKey);
}

// Spec 144 rule 17: per currency, spent = Σ expenses - Σ incomes of the effective rows (transfer sides out, fees and
// split adjustments in); planned = the projected card purchases plus the extra planned amounts (recurrence projections).
export function computeTripTotals(
  rows: TripRow[],
  tripCurrency: null | string,
  planned: { currency: string; value: number }[] = [],
): TripCurrencyTotal[] {
  const totals = new Map<string, TripCurrencyTotal>();

  function tileOf(currency: string): TripCurrencyTotal {
    const found = totals.get(currency) ?? { currency, planned: 0, spent: 0 };
    totals.set(currency, found);

    return found;
  }
  function sign(type: TransactionType): number {
    return type === TransactionType.EXPENSE ? 1 : -1;
  }

  for (const row of rows) {
    if (isOutsideTotal(row)) {
      continue;
    }

    const tile = tileOf(row.currency);

    if (row.projected) {
      tile.planned += row.value;
    } else {
      tile.spent += sign(row.type) * row.value;
    }
  }

  for (const extra of planned) {
    tileOf(extra.currency).planned += extra.value;
  }

  function rank(currency: string): number {
    const fixed = CURRENCY_ORDER.indexOf(currency);

    if (fixed >= 0) {
      return fixed;
    }

    return currency === tripCurrency ? CURRENCY_ORDER.length : CURRENCY_ORDER.length + 1;
  }

  return [...totals.values()].sort(
    (a, b) => rank(a.currency) - rank(b.currency) || a.currency.localeCompare(b.currency),
  );
}
