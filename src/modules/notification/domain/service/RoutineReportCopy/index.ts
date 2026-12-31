import { NotificationSnapshot } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 183 FR 21-23: the push text of a routine report notice, pure and in the recipient's locale. Only numbers and the name of the
// family (or "Personal"): never a task name, a note or another person's name.
export interface ReportText {
  body: string;
  title: string;
}

const MONTHS: Record<NotificationLocale, { long: string[]; short: string[] }> = {
  'en-US': {
    long: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  'pt-BR': {
    long: [
      'janeiro',
      'fevereiro',
      'março',
      'abril',
      'maio',
      'junho',
      'julho',
      'agosto',
      'setembro',
      'outubro',
      'novembro',
      'dezembro',
    ],
    short: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
  },
};
const DASH = '–';

function dayOf(date: string): number {
  return Number(date.slice(8, 10));
}
function monthIndex(date: string): number {
  return Number(date.slice(5, 7)) - 1;
}
function percent(rate: null | number | undefined): string {
  return rate === null || rate === undefined ? '—' : `${rate}%`;
}
function personalName(en: boolean): string {
  return en ? 'Personal' : 'Pessoal';
}
// "week of Dec 21–27", "week of Dec 28–Jan 3" / "semana de 21 a 27 dez", "semana de 28 dez a 3 jan".
export function reportBody(snapshot: NotificationSnapshot, locale: NotificationLocale): string {
  const en = locale === 'en-US';
  const done = snapshot.done ?? 0;
  const missed = snapshot.missed ?? 0;
  const counts = en ? `${done} done, ${missed} missed` : `${done} feitas, ${missed} perdidas`;
  const personal = snapshot.ownerName === undefined;
  const owner = personal ? personalName(en) : snapshot.ownerName;
  const line = `${owner}: ${percent(snapshot.reportRate)} (${counts}).`;

  return personal ? line : `${line} ${en ? 'You' : 'Você'}: ${percent(snapshot.mine)}.`;
}
export function reportText(snapshot: NotificationSnapshot, locale: NotificationLocale): ReportText {
  return { body: reportBody(snapshot, locale), title: reportTitle(snapshot, locale) };
}
export function reportTitle(snapshot: NotificationSnapshot, locale: NotificationLocale): string {
  const start = snapshot.periodStart ?? '';
  const end = snapshot.periodEnd ?? start;
  const label =
    snapshot.reportKind === 'MONTH'
      ? MONTHS[locale].long[monthIndex(start)]
      : weekLabel(start, end, locale);

  return `${locale === 'en-US' ? 'Routines' : 'Rotinas'}: ${label}`;
}

function weekLabel(start: string, end: string, locale: NotificationLocale): string {
  const months = MONTHS[locale].short;
  const sameMonth = monthIndex(start) === monthIndex(end);

  if (locale === 'en-US') {
    return sameMonth
      ? `week of ${months[monthIndex(start)]} ${dayOf(start)}${DASH}${dayOf(end)}`
      : `week of ${months[monthIndex(start)]} ${dayOf(start)}${DASH}${months[monthIndex(end)]} ${dayOf(end)}`;
  }

  return sameMonth
    ? `semana de ${dayOf(start)} a ${dayOf(end)} ${months[monthIndex(end)]}`
    : `semana de ${dayOf(start)} ${months[monthIndex(start)]} a ${dayOf(end)} ${months[monthIndex(end)]}`;
}
