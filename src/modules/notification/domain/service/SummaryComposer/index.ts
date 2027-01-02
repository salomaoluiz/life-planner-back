import {
  dedupeKeyOf,
  NotificationItem,
  NotificationItemInput,
} from '@notification/domain/entity/NotificationItem';
import {
  NOTIFICATION_ITEM_STATES,
  NOTIFICATION_TYPES,
  NotificationLocale,
} from '@notification/domain/enum';
import { financeInboxLine } from '@notification/domain/service/FinanceInboxNoticeCopy';
import { RoutineCommentNoticeCopy } from '@notification/domain/service/RoutineCommentNoticeCopy';
import {
  lateText,
  reminderText as routineReminderText,
  summaryLine,
  summaryTitle,
  turnText,
} from '@notification/domain/service/RoutineNoticeCopy';
import { RoutinePointsNoticeCopy } from '@notification/domain/service/RoutinePointsNoticeCopy';
import { reportText } from '@notification/domain/service/RoutineReportCopy';
import { RoutineSwapNoticeCopy } from '@notification/domain/service/RoutineSwapNoticeCopy';
import {
  reminderText,
  travelLine,
  urgentTravelText,
} from '@notification/domain/service/TravelNoticeCopy';

export interface ComposedNotice {
  body: string;
  items: NotificationItem[];
  title: string;
}

const DESCRIPTION_LIMIT = 40;
const BODY_NAMES = 3;
const TITLE_MAX = 120;
const BODY_MAX = 300;

// Spec 124 FR 12 and 17. The push text is rendered here from the same strings the apps use.
const COPY = {
  'en-US': {
    summary: (count: number) => `Today: ${count} notices`,
    summaryUrgent: (urgent: number, upcoming: number) =>
      `Today: ${urgent} due, ${upcoming} in the next days`,
    urgentBill: (name: string) => `Bill due today: ${name}`,
    urgentInvoice: (name: string) => `Invoice due today: ${name}`,
    urgentReview: (name: string) => `Review due: ${name}`,
    urgentStock: (name: string) => `Expires today: ${name}`,
    // Spec 132 FR 21: [title, body] per reason.
    marketCloseMissing: (count: number) => [
      'Closing quotes not updated',
      `No source answered for ${count} assets. They go first in the next run.`,
    ],
    marketExhausted: (date: string) => [
      'brapi quota used up',
      `Until ${date} everything comes from the free sources.`,
    ],
    marketReserved: (percent: number, date: string) => [
      `brapi at ${percent}% of its quota`,
      `Automatic quotes moved to free sources until ${date}.`,
    ],
  },
  'pt-BR': {
    marketCloseMissing: (count: number) => [
      'Cotações de fechamento não atualizadas',
      `Nenhuma fonte respondeu para ${count} ativos. Eles vão primeiro no próximo horário.`,
    ],
    marketExhausted: (date: string) => [
      'Cota da Brapi esgotada',
      `Até ${date} tudo vem das fontes gratuitas.`,
    ],
    marketReserved: (percent: number, date: string) => [
      `Brapi em ${percent}% da cota`,
      `As cotações automáticas passaram para as fontes gratuitas até ${date}.`,
    ],
    summary: (count: number) => `Hoje: ${count} avisos`,
    summaryUrgent: (urgent: number, upcoming: number) =>
      `Hoje: ${urgent} vencem, ${upcoming} nos próximos dias`,
    urgentBill: (name: string) => `Conta vence hoje: ${name}`,
    urgentInvoice: (name: string) => `Fatura vence hoje: ${name}`,
    urgentReview: (name: string) => `Revisão da vez: ${name}`,
    urgentStock: (name: string) => `Vence hoje: ${name}`,
  },
} as const;

function byOrder(a: NotificationItemInput, b: NotificationItemInput): number {
  return (
    NOTIFICATION_ITEM_STATES.indexOf(a.state) - NOTIFICATION_ITEM_STATES.indexOf(b.state) ||
    a.dueDate.localeCompare(b.dueDate) ||
    NOTIFICATION_TYPES.indexOf(a.type) - NOTIFICATION_TYPES.indexOf(b.type) ||
    a.snapshot.description.localeCompare(b.snapshot.description)
  );
}
// Accent- and case-insensitive order of the names (the same rule as the routine module's `nameKey`).
function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
function sortKey(name: string | undefined): string {
  return (name ?? '').trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Spec 165 FR 36: every FINANCE_INBOX item of the user becomes ONE line summing the open items of every owner.
interface RoutineLines {
  count: number;
  overdue: number;
  timed: number;
  today: number;
}

function bodyEntries(items: NotificationItem[], locale: NotificationLocale): string[] {
  const entries: string[] = [];
  let inboxAdded = false;

  for (const item of items) {
    if (item.type === 'FINANCE_INBOX') {
      if (!inboxAdded) {
        entries.push(cut(financeInboxLine(items, locale), DESCRIPTION_LIMIT * 2));
        inboxAdded = true;
      }

      continue;
    }

    entries.push(
      item.type.startsWith('TRAVEL_')
        ? cut(travelLine(item, locale), DESCRIPTION_LIMIT * 2)
        : cut(item.snapshot.description, DESCRIPTION_LIMIT),
    );
  }

  return entries;
}
// Spec 180 FR 11-13: the `ROUTINE_DAY` lines of a summary: today's tasks and the overdue ones (`count` of each line).
function routineLines(items: NotificationItem[]): null | RoutineLines {
  const lines = items.filter((item) => item.type === 'ROUTINE_DAY');

  if (lines.length === 0) {
    return null;
  }

  const today = lines.find((item) => item.snapshot.routineEvent === 'DAY_TODAY');
  const overdue = lines.find((item) => item.snapshot.routineEvent === 'DAY_OVERDUE');
  const todayCount = today?.snapshot.count ?? 0;
  const overdueCount = overdue?.snapshot.count ?? 0;

  return {
    count: todayCount > 0 ? todayCount : overdueCount,
    overdue: overdueCount,
    timed: today?.snapshot.timed ?? 0,
    today: todayCount,
  };
}

// FR 10-12: DUE_TODAY first (urgent), then OVERDUE, then UPCOMING by date, type and description. `null` for no items.
export function composeSummary(
  inputs: NotificationItemInput[],
  locale: NotificationLocale,
): ComposedNotice | null {
  if (inputs.length === 0) {
    return null;
  }

  const items = [...inputs]
    .sort(byOrder)
    .map(
      (item, position): NotificationItem => ({ ...item, dedupeKey: dedupeKeyOf(item), position }),
    );
  // Spec 180 decision 6: the routine lines are counted apart (their `count`), never as urgent or other notices.
  const routine = routineLines(items);
  const plain = items.filter((item) => item.type !== 'ROUTINE_DAY');
  const urgent = plain.filter((item) => item.state === 'DUE_TODAY').length;
  const others = plain.length - urgent;
  const copy = COPY[locale];
  const plainTitle =
    urgent > 0 && others > 0 ? copy.summaryUrgent(urgent, others) : copy.summary(items.length);
  const title = routine
    ? summaryTitle({ others, routine: routine.count, urgent }, locale)
    : plainTitle;
  const entries = [
    ...(routine ? [summaryLine(routine, locale)] : []),
    ...bodyEntries(plain, locale),
  ];
  const names = entries.slice(0, BODY_NAMES);
  const rest = entries.length - BODY_NAMES;
  const body = rest > 0 ? `${names.join(', ')} +${rest}` : names.join(', ');

  return { body: cut(body, BODY_MAX), items, title: cut(title, TITLE_MAX) };
}

// Spec 157 FR 4: a timed travel reminder, one item, texts from the travel catalog.
export function composeReminder(
  input: NotificationItemInput,
  locale: NotificationLocale,
  noticeDate: string,
): ComposedNotice {
  const text = reminderText(input, locale, noticeDate);

  return {
    body: cut(text.body, BODY_MAX),
    items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
    title: cut(text.title, TITLE_MAX),
  };
}

// Spec 180 FR 9, 14: reminders (or overdue pushes) of one recipient and one minute as ONE notice, one item per occurrence ordered
// by routine name, then task name.
export function composeRoutineGroup(
  inputs: NotificationItemInput[],
  locale: NotificationLocale,
  kind: 'LATE' | 'REMINDER',
): ComposedNotice {
  const sorted = [...inputs].sort(
    (a, b) =>
      sortKey(a.snapshot.routineName).localeCompare(sortKey(b.snapshot.routineName)) ||
      sortKey(a.snapshot.taskName).localeCompare(sortKey(b.snapshot.taskName)),
  );
  const text = kind === 'LATE' ? lateText(sorted, locale) : routineReminderText(sorted, locale);

  return {
    body: cut(text.body, BODY_MAX),
    items: sorted.map(
      (item, position): NotificationItem => ({ ...item, dedupeKey: dedupeKeyOf(item), position }),
    ),
    title: cut(text.title, TITLE_MAX),
  };
}

// Spec 183 FR 21-23: the routine report push, one item, the text from the report copy (numbers only).
export function composeReport(
  input: NotificationItemInput,
  locale: NotificationLocale,
): ComposedNotice {
  const text = reportText(input.snapshot, locale);

  return {
    body: cut(text.body, BODY_MAX),
    items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
    title: cut(text.title, TITLE_MAX),
  };
}

// Spec 177 FR 19: a write-time event notice (one item, text from the swap catalog, never a line of a summary).
export function composeEvent(
  input: NotificationItemInput,
  locale: NotificationLocale,
): ComposedNotice {
  let text: { body: string; title: string };

  if (input.type === 'ROUTINE_COMMENT') {
    text = RoutineCommentNoticeCopy.fromItem(input, locale);
  } else if (input.type === 'ROUTINE_POINTS') {
    text = RoutinePointsNoticeCopy.text(input, locale);
  } else {
    text = RoutineSwapNoticeCopy.text(input, locale);
  }

  return {
    body: text.body,
    items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
    title: text.title,
  };
}

// FR 17: no amounts in the push (lock screens).
export function composeUrgent(
  input: NotificationItemInput,
  locale: NotificationLocale,
): ComposedNotice {
  const copy = COPY[locale];

  if (input.type === 'MARKET_DATA_SOURCE') {
    return composeMarketData(input, locale);
  }

  if (
    input.type === 'ROUTINE_SWAP' ||
    input.type === 'ROUTINE_POINTS' ||
    input.type === 'ROUTINE_COMMENT'
  ) {
    return composeEvent(input, locale);
  }

  // Spec 180: `ROUTINE_ALERT` is the turn alert (to the user in `userIds`) or one overdue push; the other routine types are
  // never urgent notices (the reminder is grouped by `composeRoutineGroup`, the day lines live in the summary).
  if (input.type === 'ROUTINE_ALERT') {
    const text =
      input.snapshot.routineEvent === 'TURN'
        ? turnText(input, input.userIds?.[0] ?? '', locale)
        : lateText([input], locale);

    return {
      body: cut(text.body, BODY_MAX),
      items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
      title: cut(text.title, TITLE_MAX),
    };
  }

  if (
    input.type === 'ROUTINE_DAY' ||
    input.type === 'ROUTINE_REMINDER' ||
    input.type === 'ROUTINE_REPORT'
  ) {
    throw new Error(`${input.type} is never an urgent notice`);
  }

  if (input.type === 'FINANCE_INBOX') {
    const line = cut(financeInboxLine([input], locale), BODY_MAX);

    return {
      body: line,
      items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
      title: cut(line, TITLE_MAX),
    };
  }

  if (
    input.type === 'TRAVEL_DAY_EXPENSES' ||
    input.type === 'TRAVEL_BUDGET' ||
    input.type === 'TRAVEL_FX_ALERT'
  ) {
    const text = urgentTravelText(input, locale);

    return {
      body: cut(text.body, BODY_MAX),
      items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
      title: cut(text.title, TITLE_MAX),
    };
  }

  const name = cut(input.snapshot.description, DESCRIPTION_LIMIT);
  const title = {
    FINANCE_BILL_DUE: copy.urgentBill,
    FINANCE_INVOICE_DUE: copy.urgentInvoice,
    INVESTMENT_REVIEW_DUE: copy.urgentReview,
    STOCK_EXPIRING: copy.urgentStock,
    STOCK_OPENED_EXPIRING: copy.urgentStock,
    TRAVEL_BOOKING: copy.urgentStock,
    TRAVEL_CLOSING: copy.urgentStock,
    TRAVEL_PREPARATION: copy.urgentStock,
    TRAVEL_STATUS: copy.urgentStock,
  }[
    input.type as Exclude<
      NotificationItemInput['type'],
      | 'FINANCE_INBOX'
      | 'MARKET_DATA_SOURCE'
      | 'ROUTINE_ALERT'
      | 'ROUTINE_COMMENT'
      | 'ROUTINE_DAY'
      | 'ROUTINE_POINTS'
      | 'ROUTINE_REMINDER'
      | 'ROUTINE_REPORT'
      | 'ROUTINE_SWAP'
      | 'TRAVEL_BUDGET'
      | 'TRAVEL_DAY_EXPENSES'
      | 'TRAVEL_FX_ALERT'
    >
  ](name);
  const { accountName, cardName, location, ownerName } = input.snapshot;
  const body =
    input.module === 'STOCK' ? [location, ownerName] : [cardName ?? accountName, ownerName];

  return {
    body: cut(body.filter(Boolean).join(' · '), BODY_MAX),
    items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
    title: cut(title, TITLE_MAX),
  };
}
// Spec 132 FR 21: the reason of the notice comes from the snapshot; the dates read day/month in pt-BR.
export function testPushTitle(locale: NotificationLocale): string {
  return locale === 'en-US' ? 'Notifications are working' : 'Notificações funcionando';
}

function composeMarketData(
  input: NotificationItemInput,
  locale: NotificationLocale,
): ComposedNotice {
  const copy = COPY[locale];
  const { count = 0, percent = 0, reason, resetsOn = '' } = input.snapshot;
  const [, month, day] = resetsOn.split('-');
  const date = locale === 'en-US' ? `${month}/${day}` : `${day}/${month}`;
  const texts = {
    BRAPI_EXHAUSTED: copy.marketExhausted(date),
    BRAPI_RESERVED: copy.marketReserved(percent, date),
    CLOSE_MISSING: copy.marketCloseMissing(count),
  };
  const [title, body] = texts[reason ?? 'BRAPI_RESERVED'];

  return {
    body: cut(body, BODY_MAX),
    items: [{ ...input, dedupeKey: dedupeKeyOf(input), position: 0 }],
    title: cut(title, TITLE_MAX),
  };
}
