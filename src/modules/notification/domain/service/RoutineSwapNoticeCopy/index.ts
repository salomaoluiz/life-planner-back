import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationLocale } from '@notification/domain/enum';

// Spec 177 FR 19 and section 8: the texts of the `ROUTINE_SWAP` notices, composed when the notice is written, in the
// locale of the recipient. The wording is the one of the spec keys `notifications.routineSwap.*`.
export interface SwapWhenInput {
  // `YYYY-MM-DD` of the occurrence and the viewer's today.
  dueDate: string;
  time: { kind: 'ANY' } | { kind: 'EXACT'; time: string } | { kind: 'PERIOD'; period: string };
  today: string;
}

const WEEKDAYS: Record<NotificationLocale, string[]> = {
  'en-US': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  'pt-BR': ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
};
const PERIODS: Record<NotificationLocale, Record<string, string>> = {
  'en-US': { AFTERNOON: 'afternoon', EVENING: 'evening', MORNING: 'morning' },
  'pt-BR': { AFTERNOON: 'tarde', EVENING: 'noite', MORNING: 'manhã' },
};
const WORDS: Record<NotificationLocale, { today: string; tomorrow: string }> = {
  'en-US': { today: 'today', tomorrow: 'tomorrow' },
  'pt-BR': { today: 'hoje', tomorrow: 'amanhã' },
};
const TITLE_MAX = 120;
const BODY_MAX = 300;

function addOneDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}
function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
function dayLabel(
  input: SwapWhenInput,
  locale: NotificationLocale,
): { relative: boolean; text: string } {
  if (input.dueDate === input.today) {
    return { relative: true, text: WORDS[locale].today };
  }

  if (input.dueDate === addOneDay(input.today)) {
    return { relative: true, text: WORDS[locale].tomorrow };
  }

  const weekday = new Date(Date.parse(`${input.dueDate}T00:00:00.000Z`)).getUTCDay();

  return {
    relative: false,
    text: `${WEEKDAYS[locale][weekday]} ${Number(input.dueDate.slice(8, 10))}`,
  };
}

// "today 20:00", "tomorrow", "Fri 25 · morning": the day (relative or weekday and number) and the time or period when it has one.
export function whenLabel(input: SwapWhenInput, locale: NotificationLocale): string {
  const day = dayLabel(input, locale);
  const separator = day.relative ? ' ' : ' · ';

  if (input.time.kind === 'EXACT') {
    return `${day.text}${separator}${input.time.time}`;
  }

  if (input.time.kind === 'PERIOD') {
    return `${day.text}${separator}${PERIODS[locale][input.time.period] ?? input.time.period.toLowerCase()}`;
  }

  return day.text;
}

function sentence(item: NotificationItemInput, locale: NotificationLocale): string {
  const {
    actorName = '',
    swapEvent,
    swapKind,
    taskName = '',
    theirsName = '',
    when = '',
    yoursName = '',
  } = item.snapshot;
  const ownerName = item.snapshot.ownerName ?? '';
  const en = locale === 'en-US';

  switch (swapEvent) {
    case 'CHANGED':
      return en
        ? `${actorName} changed "${taskName}" ${when} to ${ownerName}.`
        : `${actorName} mudou "${taskName}" ${when} para ${ownerName}.`;
    case 'REFUSED':
      return en
        ? `${actorName} refused "${taskName}" ${when}.`
        : `${actorName} recusou "${taskName}" ${when}.`;
    case 'REQUEST':
      if (swapKind === 'SWAP') {
        return en
          ? `${actorName} proposes a swap: ${theirsName} for ${yoursName}.`
          : `${actorName} propõe uma troca: ${theirsName} por ${yoursName}.`;
      }

      return en
        ? `${actorName} asks you to take a task: ${taskName} · ${when}. Tap to accept or refuse.`
        : `${actorName} pede para você pegar uma tarefa: ${taskName} · ${when}. Toque para aceitar ou recusar.`;
    default:
      // ACCEPTED and TAKEN ("taken by X" to the other members of an open request) read the same: X took it.
      return en
        ? `${actorName} took "${taskName}" ${when}.`
        : `${actorName} pegou "${taskName}" ${when}.`;
  }
}

export const RoutineSwapNoticeCopy = {
  text(item: NotificationItemInput, locale: NotificationLocale): { body: string; title: string } {
    const text = sentence(item, locale);

    return { body: cut(text, BODY_MAX), title: cut(text, TITLE_MAX) };
  },
  whenLabel,
};
