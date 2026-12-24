import { NotificationLocale, NotificationType } from '@notification/domain/enum';

export interface NotificationPreferences {
  billLeadDays: number;
  disabledTypes: NotificationType[];
  invoiceLeadDays: number;
  // YYYY-MM-DD, the local date of the last summary.
  lastSummaryOn: null | string;
  locale: NotificationLocale;
  quietEndMinute: number;
  quietStartMinute: number;
  summaryMinute: number;
  timeZone: string;
  userId: string;
}

// Spec 183: the routine report push is opt-in, so a user without a row (or with a new one) has it off.
export const DEFAULT_DISABLED_TYPES: NotificationType[] = ['ROUTINE_REPORT'];
export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

// FR 35: a user needs no row until the first change.
export function defaultPreferences(userId: string): NotificationPreferences {
  return {
    billLeadDays: 3,
    disabledTypes: [...DEFAULT_DISABLED_TYPES],
    invoiceLeadDays: 3,
    lastSummaryOn: null,
    locale: 'pt-BR',
    quietEndMinute: 420,
    quietStartMinute: 1320,
    summaryMinute: 480,
    timeZone: DEFAULT_TIME_ZONE,
    userId,
  };
}
