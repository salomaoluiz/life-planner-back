import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 189 FR 25: the texts of the `ROUTINE_POINTS` notices, composed when the notice is written, in the locale of the recipient.
// Only first names, reward names and numbers: never e-mails or amounts of money.
const TITLE_MAX = 120;
const BODY_MAX = 300;

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
function first(name: string | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}
// "December" / "dezembro" from `YYYY-MM`.
export function monthName(month: string, locale: NotificationLocale): string {
  const [year, value] = month.split('-').map(Number);

  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, value - 1, 1)),
  );
}

function sentence(item: NotificationItemInput, locale: NotificationLocale): string {
  const { actorName, goalMonth = '', pointsEvent, refuseReason, rewardName = '' } = item.snapshot;
  const points = item.snapshot.pointsValue ?? 0;
  const who = first(actorName);
  const en = locale === 'en-US';

  switch (pointsEvent) {
    case 'CONFIRMED':
      return en ? `${who} confirmed: ${rewardName}` : `${who} confirmou: ${rewardName}`;
    case 'GOAL_REACHED': {
      const month = goalMonth === '' ? '' : monthName(goalMonth, locale);

      return en
        ? `Family goal reached: ${rewardName} (${points.toLocaleString(locale)} points in ${month})`
        : `Meta da família batida: ${rewardName} (${points.toLocaleString(locale)} pontos em ${month})`;
    }
    case 'REFUSED': {
      const base = en ? `${who} refused: ${rewardName}` : `${who} recusou: ${rewardName}`;

      return refuseReason ? `${base} · ${refuseReason}` : base;
    }
    default:
      return en
        ? `${who} asked for: ${rewardName} (${points.toLocaleString(locale)} points)`
        : `${who} pediu: ${rewardName} (${points.toLocaleString(locale)} pontos)`;
  }
}

export const RoutinePointsNoticeCopy = {
  text(item: NotificationItemInput, locale: NotificationLocale): { body: string; title: string } {
    const text = sentence(item, locale);

    return { body: cut(text, BODY_MAX), title: cut(text, TITLE_MAX) };
  },
};
