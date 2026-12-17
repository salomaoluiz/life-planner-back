import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 165 FR 36: the daily summary line of the "To record" inbox. On the last day of the month, when the open
// reinvestment item exists, the line names it with its amount; otherwise it counts the open items of every owner.
const SHORT_MONTHS: Record<NotificationLocale, string[]> = {
  'en-US': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  'pt-BR': ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
};

export function financeInboxLine(
  items: NotificationItemInput[],
  locale: NotificationLocale,
): string {
  const reinvestments = items.filter((item) => item.snapshot.reinvestmentCents !== undefined);

  if (reinvestments.length > 0) {
    const cents = reinvestments.reduce(
      (sum, item) => sum + (item.snapshot.reinvestmentCents ?? 0),
      0,
    );
    const month =
      reinvestments[0].snapshot.reinvestmentMonth ?? reinvestments[0].dueDate.slice(0, 7);

    return reinvestmentLine(locale, month, cents);
  }

  const count = items.reduce((sum, item) => sum + (item.snapshot.count ?? 0), 0);

  return locale === 'en-US' ? `${count} items to record` : `${count} itens para lançar`;
}
export function isLastDayOfMonth(date: string): boolean {
  const [year, month, day] = date.split('-').map(Number);

  if (!year || !month || !day) {
    return false;
  }

  return new Date(Date.UTC(year, month, 0)).getUTCDate() === day;
}
export function reinvestmentLine(
  locale: NotificationLocale,
  monthIso: string,
  cents: number,
): string {
  const name = monthName(monthIso, locale);
  const amount = formatBrlCents(cents, locale);

  return locale === 'en-US'
    ? `Reinvestment ${name}: ${amount}`
    : `Reinvestimento de ${name}: ${amount}`;
}

function formatBrlCents(cents: number, locale: NotificationLocale): string {
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const rest = absolute % 100;
  const thousandSeparator = locale === 'pt-BR' ? '.' : ',';
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);

  if (rest === 0) {
    return `R$ ${grouped}`;
  }

  return `R$ ${grouped}${locale === 'pt-BR' ? ',' : '.'}${String(rest).padStart(2, '0')}`;
}
function monthName(monthIso: string, locale: NotificationLocale): string {
  const month = Number(monthIso.slice(5, 7));

  return SHORT_MONTHS[locale][month - 1] ?? monthIso.slice(5, 7);
}
