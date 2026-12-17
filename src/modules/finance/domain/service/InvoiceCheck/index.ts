import { computeValue, effectiveRate, FX_RATE_DECIMALS } from '@finance/domain/service/LocalAmount';

// Spec 163 FR 26: every arithmetic rule of the invoice check. Money is in integer minor units, the IOF in basis points
// (350 = 3.50%), rates are decimal strings with 6 places and each row rounds half up on its own (totals are sums of the
// rounded rows, never a second rounding).
export const DEFAULT_IOF_BP = 350;
export const MAX_IOF_BP = 2000;

export interface CheckedRow {
  base: number;
  iof: number;
  value: number;
}
export interface GroupTotals {
  base: number;
  difference: number;
  differenceBp: number;
  effectiveRate: null | string;
  estimated: number;
  iof: number;
  real: number;
}
export interface GroupTotalsRow {
  base: number;
  estimated: number;
  iofBp: number;
  originalAmount: number;
}
export interface RateRow {
  originalAmount: number;
  value: number;
}

export function averageEstimateRate(rows: RateRow[], currency: string): null | string {
  const original = rows.reduce((sum, row) => sum + row.originalAmount, 0);

  if (original === 0) {
    return null;
  }

  return effectiveRate(
    rows.reduce((sum, row) => sum + row.value, 0),
    original,
    currency,
  );
}
export function baseFromRate(originalAmount: number, currency: string, rate: string): number {
  return computeValue(originalAmount, rate, currency);
}
export function confirmValue(base: number, iofBp: number): CheckedRow {
  const iof = iofFor(base, iofBp);

  return { base, iof, value: base + iof };
}
export function groupTotals(rows: GroupTotalsRow[], currency: string): GroupTotals {
  const estimated = rows.reduce((sum, row) => sum + row.estimated, 0);
  const base = rows.reduce((sum, row) => sum + row.base, 0);
  const iof = rows.reduce((sum, row) => sum + iofFor(row.base, row.iofBp), 0);
  const real = base + iof;
  const original = rows.reduce((sum, row) => sum + row.originalAmount, 0);

  return {
    base,
    difference: real - estimated,
    differenceBp: estimated === 0 ? 0 : Math.round(((real - estimated) / estimated) * 10000),
    effectiveRate: original === 0 ? null : effectiveRate(real, original, currency),
    estimated,
    iof,
    real,
  };
}
export function iofFor(base: number, iofBp: number): number {
  return Math.floor((base * iofBp * 2 + 10000) / 20000);
}
export function isValidIofBp(iofBp: number): boolean {
  return Number.isInteger(iofBp) && iofBp >= 0 && iofBp <= MAX_IOF_BP;
}

export { FX_RATE_DECIMALS };
