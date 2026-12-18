import { FinanceInboxKind } from '@finance/domain/enum';
import { InboxMessageLocale } from '@finance/domain/service/InboxMessage';
import { normalizeInboxText } from '@finance/domain/service/InboxSourceMatch';
import { hashToken } from '@shared/infra/token';

// Spec 165 FR 24-29: limits and messages of the external create endpoint.
export const INBOX_EXTERNAL_DESCRIPTION_MAX = 100;
export const INBOX_EXTERNAL_SOURCE_MAX = 100;
export const INBOX_OPEN_ITEM_LIMIT = 500;
export const INBOX_DEDUP_WINDOW_MS = 2 * 60 * 1000;
export const INBOX_EXTERNAL_RATE_LIMIT = 60;
export const INBOX_EXTERNAL_RATE_WINDOW_MS = 60 * 60 * 1000;

export type InboxExternalErrorCode =
  | 'AMOUNT_INVALID'
  | 'DATE_OUT_OF_RANGE'
  | 'DESCRIPTION_INVALID'
  | 'INBOX_FULL'
  | 'KIND_INVALID'
  | 'OWNER_ARCHIVED'
  | 'OWNER_FORBIDDEN'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SOURCE_INVALID';

const MESSAGES: Record<InboxMessageLocale, Record<InboxExternalErrorCode, string>> = {
  'en-US': {
    AMOUNT_INVALID: 'Invalid amount',
    DATE_OUT_OF_RANGE: 'Invalid date or more than 1 year away from today',
    DESCRIPTION_INVALID: 'Invalid description: use 1 to 100 characters',
    INBOX_FULL: 'Limit of 500 items to record reached',
    KIND_INVALID: 'Invalid kind: use EXPENSE or INCOME',
    OWNER_ARCHIVED: 'Family is archived',
    OWNER_FORBIDDEN: 'No access to this target',
    RATE_LIMIT_EXCEEDED: 'Too many requests; try again later',
    SOURCE_INVALID: 'Invalid source: use up to 100 characters',
  },
  'pt-BR': {
    AMOUNT_INVALID: 'Valor inválido',
    DATE_OUT_OF_RANGE: 'Data inválida ou mais de 1 ano de distância de hoje',
    DESCRIPTION_INVALID: 'Descrição inválida: use de 1 a 100 caracteres',
    INBOX_FULL: 'Limite de 500 itens para lançar atingido',
    KIND_INVALID: 'Tipo inválido: use EXPENSE ou INCOME',
    OWNER_ARCHIVED: 'Família arquivada',
    OWNER_FORBIDDEN: 'Sem acesso a este destino',
    RATE_LIMIT_EXCEEDED: 'Muitas solicitações; tente novamente mais tarde',
    SOURCE_INVALID: 'Origem inválida: use até 100 caracteres',
  },
};

// One-line message readable in the Shortcut, in the user's language (spec 165 FR 29).
export function inboxExternalErrorMessage(
  locale: InboxMessageLocale,
  code: InboxExternalErrorCode,
): string {
  return MESSAGES[locale][code];
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(value: string): boolean {
  if (!CALENDAR_DATE.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function addYears(date: string, years: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const targetYear = year + years;
  const lastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);

  return `${String(targetYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

// Spec 165 FR 25: not more than 1 calendar year away from today (both days in the user's time zone).
export function isInboxDateAllowed(date: string, today: string): boolean {
  if (!isCalendarDate(date) || !isCalendarDate(today)) {
    return false;
  }

  return date >= addYears(today, -1) && date <= addYears(today, 1);
}

// Spec 165 FR 28: same token, normalized description, amount, date and kind within 2 minutes.
export interface InboxDedupKeyParams {
  amount: number;
  date: string;
  description: string;
  kind: FinanceInboxKind;
  tokenId: string;
}

export function inboxDedupKey(params: InboxDedupKeyParams): string {
  return hashToken(
    [
      params.tokenId,
      normalizeInboxText(params.description),
      String(params.amount),
      params.date,
      params.kind,
    ].join('|'),
  );
}
