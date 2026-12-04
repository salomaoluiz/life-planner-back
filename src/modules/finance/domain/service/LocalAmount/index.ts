import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';

// Spec 145: a trip expense typed in the destination currency on a BRL source. `value` stays the BRL amount in cents.
export const FX_RATE_SOURCES = ['AWESOMEAPI', 'PTAX', 'MANUAL'] as const;
export type FxRateSource = (typeof FX_RATE_SOURCES)[number];

export const MAX_FX_RATE = 100000;
export const FX_RATE_DECIMALS = 6;

export interface AmountDifference {
  cents: number;
  percent: number;
}
export interface LocalAmount {
  fxRate: string;
  fxRateSource: FxRateSource;
  originalAmount: number;
  originalCurrency: string;
}

// `fxRate` is "1 <currency> in BRL"; the original amount is in the currency's minor units, `value` in BRL cents.
// Rates are decimal strings; the product runs on scaled integers (BigInt) so no float ever rounds a stored amount.
export function computeValue(
  originalAmount: number,
  fxRate: string,
  originalCurrency: string,
): number {
  const { digits, scaled } = scaleRate(fxRate);
  const numerator = BigInt(originalAmount) * scaled * 100n;
  const denominator = BigInt(minorUnitFactor(originalCurrency)) * 10n ** BigInt(digits);

  return Number((numerator * 2n + denominator) / (denominator * 2n));
}
export function isValidFxRate(fxRate: string): boolean {
  if (!new RegExp(`^\\d{1,6}(\\.\\d{1,${FX_RATE_DECIMALS}})?$`).test(fxRate)) {
    return false;
  }

  const numeric = Number(fxRate);

  return numeric > 0 && numeric <= MAX_FX_RATE;
}

// Effective rate BRL per unit of the original currency, 6 decimals ("value / originalAmount").
export function difference(estimated: number, real: number): AmountDifference {
  const cents = real - estimated;
  const percent = estimated === 0 ? 0 : Math.round((cents / estimated) * 10000) / 100;

  return { cents, percent };
}
export function effectiveRate(
  value: number,
  originalAmount: number,
  originalCurrency: string,
): string {
  const perUnit = value / 100 / (originalAmount / minorUnitFactor(originalCurrency));

  return perUnit.toFixed(FX_RATE_DECIMALS);
}

function scaleRate(fxRate: string): { digits: number; scaled: bigint } {
  const [whole, fraction = ''] = fxRate.split('.');

  return { digits: fraction.length, scaled: BigInt(whole + fraction) };
}
