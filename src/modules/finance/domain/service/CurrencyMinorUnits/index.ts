// Spec 145 FR 15: ISO 4217 exponents. Every money integer is in the minor units of its currency.
const ZERO_DECIMAL = new Set(['CLP', 'JPY']);

export function fromMinorUnits(minor: number, currency: string): number {
  return minor / minorUnitFactor(currency);
}
export function minorUnitDigits(currency: string): number {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}
export function minorUnitFactor(currency: string): number {
  return 10 ** minorUnitDigits(currency);
}
export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(amount * minorUnitFactor(currency));
}
