export type InboxMessageLocale = 'en-US' | 'pt-BR';

function formatBrlAmount(locale: InboxMessageLocale, cents: number): string {
  const negative = cents < 0;
  const absolute = Math.abs(Math.trunc(cents));
  const whole = String(Math.floor(absolute / 100));
  const fraction = String(absolute % 100).padStart(2, '0');
  const thousandsSeparator = locale === 'en-US' ? ',' : '.';
  const decimalSeparator = locale === 'en-US' ? '.' : ',';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSeparator);

  return `${negative ? '-' : ''}R$ ${grouped}${decimalSeparator}${fraction}`;
}

// Spec 165 FR 27: the short text the Shortcut shows ("To record: Bakery · R$ 12.34" / "Para lançar: Padaria · R$ 12,34").
export function formatInboxMessage(
  locale: InboxMessageLocale,
  description: string,
  cents: number,
): string {
  const prefix = locale === 'en-US' ? 'To record' : 'Para lançar';

  return `${prefix}: ${description} · ${formatBrlAmount(locale, cents)}`;
}
