export type ReinvestmentLocale = 'en-US' | 'pt-BR';

export const REINVESTMENT_STEP_CENTS = 5000;

const SHORT_MONTHS: Record<ReinvestmentLocale, string[]> = {
  'en-US': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  'pt-BR': ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
};

// Spec 165 FR 13: rounds up to the next multiple of R$ 50,00.
export function ceil50(cents: number): number {
  const result = Math.ceil(cents / REINVESTMENT_STEP_CENTS) * REINVESTMENT_STEP_CENTS;
  return result === 0 ? 0 : result;
}
export function firstDayOfMonth(monthIso: string): string {
  const { month, year } = parseMonth(monthIso);

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}
export function lastDayOfMonth(monthIso: string): string {
  const { month, year } = parseMonth(monthIso);
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const yearPart = String(year).padStart(4, '0');
  const monthPart = String(month).padStart(2, '0');

  return `${yearPart}-${monthPart}-${String(day).padStart(2, '0')}`;
}

function parseMonth(monthIso: string): { month: number; year: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  const month = match ? Number(match[2]) : 0;

  if (!match || month < 1 || month > 12) {
    throw new RangeError(`Invalid month: ${monthIso}`);
  }

  return { month, year: Number(match[1]) };
}
// FR 13: desired amount = ceil50(total) - alreadyRecorded; 0 or less means there is no open item.
export function reinvestmentAmount(total: number, alreadyRecorded: number): number {
  const desired = ceil50(total) - alreadyRecorded;
  return desired > 0 ? desired : 0;
}
// FR 12/14: "Reinvestimento dez/2026" / "Reinvestment Dec 2026"; the top-up adds " (complemento)" / " (top-up)".
export function reinvestmentDescription(
  monthIso: string,
  locale: ReinvestmentLocale,
  topUp: boolean,
): string {
  const { month, year } = parseMonth(monthIso);
  const monthName = SHORT_MONTHS[locale][month - 1];
  const base =
    locale === 'en-US'
      ? `Reinvestment ${monthName} ${year}`
      : `Reinvestimento ${monthName}/${year}`;

  if (!topUp) {
    return base;
  }

  return locale === 'en-US' ? `${base} (top-up)` : `${base} (complemento)`;
}
