// Spec 168 FR 8: the arithmetic shared by the trip savings goal (161) and the finance goals. Pure: BRL cents and
// `YYYY-MM-DD` / `YYYY-MM` strings.
export interface CountableSource {
  cap: null | number;
  rateMissing: boolean;
  value: number;
}

const CENTS_PER_REAL = 100;

// Negative values count 0, then the cap.
export function countedValue(source: CountableSource): number {
  const value = source.rateMissing ? 0 : Math.max(0, source.value);

  return source.cap === null ? value : Math.min(value, source.cap);
}
// The months from the month of `from` to the month of `deadline`, both included; at least 1.
export function monthsLeftBetween(from: string, deadline: string): number {
  const months =
    (Number(deadline.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(deadline.slice(5, 7)) -
    Number(from.slice(5, 7)) +
    1;

  return Math.max(1, months);
}
export function percentBpOf(total: number, target: number): number {
  return target <= 0 ? 0 : Math.round((total * 10000) / target);
}
// Rounded UP to whole reais.
export function perMonthOf(left: number, monthsLeft: number): number {
  return left <= 0 ? 0 : Math.ceil(left / monthsLeft / CENTS_PER_REAL) * CENTS_PER_REAL;
}
