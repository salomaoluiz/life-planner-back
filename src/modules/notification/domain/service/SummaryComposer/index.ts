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
function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// Spec 165 FR 36: every FINANCE_INBOX item of the user becomes ONE line summing the open items of every owner.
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
  const urgent = items.filter((item) => item.state === 'DUE_TODAY').length;
  const others = items.length - urgent;
  const copy = COPY[locale];
  const title =
    urgent > 0 && others > 0 ? copy.summaryUrgent(urgent, others) : copy.summary(items.length);
  const entries = bodyEntries(items, locale);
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

// Spec 177 FR 19: a write-time event notice (one item, text from the swap catalog, never a line of a summary).
export function composeEvent(
  input: NotificationItemInput,
  locale: NotificationLocale,
): ComposedNotice {
  const text = RoutineSwapNoticeCopy.text(input, locale);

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

  if (input.type === 'ROUTINE_SWAP') {
    return composeEvent(input, locale);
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
