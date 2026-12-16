import {
  TripApproxTotals,
  TripCurrencyTotal,
  TripRow,
  TripWalletValuation,
} from '@finance/domain/entity/TripLink';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { computeValue } from '@finance/domain/service/LocalAmount';

const OUTSIDE_TOTAL: (null | SystemCategoryKey)[] = [
  SystemCategoryKey.TRANSFER_OUT,
  SystemCategoryKey.TRANSFER_IN,
];
const CURRENCY_ORDER = ['BRL'];

// Spec 162 FR 14: besides the transfer sides, the fee row of a currency purchase is outside the trip totals.
export function isOutsideTotal(
  row: Partial<Pick<TripRow, 'transferId'>> & Pick<TripRow, 'systemKey'>,
  valuation?: Pick<TripWalletValuation, 'purchaseTransferIds'>,
): boolean {
  if (OUTSIDE_TOTAL.includes(row.systemKey)) {
    return true;
  }

  return (
    row.systemKey === SystemCategoryKey.TRANSFER_FEE &&
    !!row.transferId &&
    !!valuation?.purchaseTransferIds.includes(row.transferId)
  );
}
// Spec 162 FR 12: the average cost of the wallet a foreign row sits on, when that account is a wallet with an average.
export function walletRateOf(
  row: Pick<TripRow, 'accountId' | 'currency'>,
  valuation?: Pick<TripWalletValuation, 'walletRates'>,
): null | string {
  if (!valuation || !row.accountId || row.currency === 'BRL') {
    return null;
  }

  return valuation.walletRates[row.accountId] ?? null;
}

// Spec 144 rule 17: per currency, spent = Σ expenses - Σ incomes of the effective rows (transfer sides out, fees and
// split adjustments in); planned = the projected card purchases plus the extra planned amounts (recurrence projections).
export function computeTripTotals(
  rows: TripRow[],
  tripCurrency: null | string,
  planned: { currency: string; value: number }[] = [],
  valuation?: Pick<TripWalletValuation, 'purchaseTransferIds'>,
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
    if (isOutsideTotal(row, valuation)) {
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

// Spec 145 rule 21: a rate needed to convert a foreign-currency row (the row's own `fx_rate` wins when it carries one).
export interface FxNeed {
  currency: string;
  date: string;
}
export type FxRateOf = (currency: string, date: string) => null | string;

function isEffective(row: TripRow, valuation?: TripWalletValuation): boolean {
  return !isOutsideTotal(row, valuation) && !row.projected;
}
function signedOf(row: TripRow): number {
  return row.type === TransactionType.EXPENSE ? 1 : -1;
}

// The (currency, date) pairs the approximate total has to look up: effective rows in another currency.
export function fxNeedsOf(rows: TripRow[], valuation?: TripWalletValuation): FxNeed[] {
  const needs = new Map<string, FxNeed>();

  for (const row of rows) {
    if (isEffective(row, valuation) && row.currency !== 'BRL' && !walletRateOf(row, valuation)) {
      needs.set(`${row.currency}|${row.date}`, { currency: row.currency, date: row.date });
    }
  }

  return [...needs.values()];
}

// Spec 145 rules 16 and 21: BRL rows count by `value`, other currencies by `value × rate` of their day; rows with no rate
// are left out and counted in `approxMissing`. Estimated rows (always BRL) add up in `estimatedBrl`.
// Spec 162 FR 12: a row on a wallet with an average counts at that average, before its own rate and the rate of its day.
export function computeApproxTotals(
  rows: TripRow[],
  rateOf: FxRateOf,
  valuation?: TripWalletValuation,
): TripApproxTotals {
  const totals: TripApproxTotals = {
    approxBrl: 0,
    approxMissing: 0,
    estimatedBrl: 0,
    estimatedCount: 0,
  };

  for (const row of rows) {
    if (!isEffective(row, valuation)) {
      continue;
    }

    const sign = signedOf(row);

    if (row.amountEstimated) {
      totals.estimatedBrl += sign * row.value;
      totals.estimatedCount += 1;
    }

    if (row.currency === 'BRL') {
      totals.approxBrl += sign * row.value;
      continue;
    }

    const rate =
      walletRateOf(row, valuation) ?? row.local?.fxRate ?? rateOf(row.currency, row.date);

    if (rate === null) {
      totals.approxMissing += 1;
      continue;
    }

    totals.approxBrl += sign * computeValue(row.value, rate, row.currency);
  }

  return totals;
}
