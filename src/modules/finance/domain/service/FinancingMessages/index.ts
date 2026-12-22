export type FinancingLocale = 'en-US' | 'pt-BR';

// Spec 167 FR 13: "{name} · parcela {k} de {total}" / "{name} · installment {k} of {total}".
export function installmentDescription(
  name: string,
  number: number,
  total: number,
  locale: FinancingLocale,
): string {
  return locale === 'en-US'
    ? `${name} · installment ${number} of ${total}`
    : `${name} · parcela ${number} de ${total}`;
}
// FR 20: the description of the paid row an extra amortization creates.
export function amortizationDescription(name: string, locale: FinancingLocale): string {
  return locale === 'en-US' ? `${name} · amortization` : `${name} · amortização`;
}
// An existing item keeps its language when a write recalculates it without knowing the locale.
export function localeOfDescription(description: string): FinancingLocale {
  return description.includes(' · installment ') ? 'en-US' : 'pt-BR';
}
