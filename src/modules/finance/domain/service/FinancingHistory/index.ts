import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { FinancingPaymentRow } from '@finance/domain/repository';
import {
  FinancingMode,
  FinancingSchedule,
  FinancingTermKind,
} from '@finance/domain/service/FinancingSchedule';

export interface FinancingHistoryItem {
  amortization?: number;
  amount?: number;
  date: string;
  difference?: number;
  extra?: number;
  id: string;
  installmentAmount?: number;
  installments?: number;
  interest?: number;
  mode?: FinancingMode;
  // Spec 171 FR 12: the term in force before a TERM_CHANGE / PAYMENT_CHANGE.
  previous?: FinancingHistoryPrevious;
  transactionId?: string;
  type: 'BALANCE_ADJUSTMENT' | 'EXTRA_PAYMENT' | 'INSTALLMENT' | 'PAYMENT_CHANGE' | 'TERM_CHANGE';
}
export interface FinancingHistoryPrevious {
  installmentAmount?: number;
  installments?: number;
  termKind: FinancingTermKind;
}

export const FINANCING_HISTORY_PAGE = 30;

// Spec 171 FR 12: the term in force before each term/payment change (events come ordered like the schedule reads them).
function previousTerms(
  financing: FinancingEntity,
  events: FinancingEventEntity[],
): Map<string, FinancingHistoryPrevious> {
  const result = new Map<string, FinancingHistoryPrevious>();
  let current: FinancingHistoryPrevious =
    financing.termKind === 'FIXED_INSTALLMENT'
      ? {
          installmentAmount: financing.installmentAmount ?? undefined,
          termKind: 'FIXED_INSTALLMENT',
        }
      : { installments: financing.installments, termKind: 'SAC' };

  for (const event of events) {
    if (event.kind === 'PAYMENT_CHANGE') {
      result.set(event.id, current);
      current = {
        installmentAmount: event.installmentAmount ?? undefined,
        termKind: 'FIXED_INSTALLMENT',
      };
    } else if (event.kind === 'TERM_CHANGE') {
      result.set(event.id, current);
      current = { installments: event.installments ?? undefined, termKind: 'SAC' };
    }
  }

  return result;
}

// Spec 167 FR 30: "Pagamentos feitos", newest first (date, then id). An installment carries the interest /
// amortization split the schedule computed for its month.
export function buildFinancingHistory(params: {
  events: FinancingEventEntity[];
  financing: FinancingEntity;
  payments: FinancingPaymentRow[];
  schedule: FinancingSchedule;
}): FinancingHistoryItem[] {
  const { events, financing, payments, schedule } = params;
  const items: FinancingHistoryItem[] = [];
  const previous = previousTerms(financing, events);
  const differences = new Map(
    schedule.months.flatMap((month) =>
      month.adjustments.map((adjustment) => [adjustment.id, adjustment.difference] as const),
    ),
  );
  const lastRowOfMonth = new Map<string, string>();

  for (const payment of payments) {
    if (payment.month) {
      lastRowOfMonth.set(payment.month, payment.transactionId);
    }
  }

  for (const payment of payments) {
    if (payment.month) {
      const result = schedule.months.find((month) => month.month === payment.month);
      const withSplit = result?.paid && lastRowOfMonth.get(payment.month) === payment.transactionId;

      items.push({
        amortization:
          withSplit && result?.paid ? result.paid.principal - result.paid.extra : undefined,
        amount: payment.amount,
        date: payment.date,
        extra: withSplit && result?.paid ? result.paid.extra : undefined,
        id: payment.transactionId,
        interest: withSplit && result?.paid ? result.paid.interest : undefined,
        transactionId: payment.transactionId,
        type: 'INSTALLMENT',
      });
    }
  }
  for (const event of events) {
    if (event.kind === 'EXTRA_PAYMENT') {
      const payment = payments.find((row) => row.eventId === event.id);

      if (payment) {
        items.push({
          amount: payment.amount,
          date: event.date,
          id: event.id,
          mode: event.mode ?? undefined,
          transactionId: payment.transactionId,
          type: 'EXTRA_PAYMENT',
        });
      }
    } else if (event.kind === 'BALANCE_ADJUSTMENT') {
      items.push({
        amount: event.balance ?? 0,
        date: event.date,
        difference: differences.get(event.id) ?? 0,
        id: event.id,
        type: 'BALANCE_ADJUSTMENT',
      });
    } else if (event.kind === 'PAYMENT_CHANGE') {
      items.push({
        date: event.date,
        id: event.id,
        installmentAmount: event.installmentAmount ?? undefined,
        previous: previous.get(event.id),
        type: 'PAYMENT_CHANGE',
      });
    } else {
      items.push({
        date: event.date,
        id: event.id,
        installments: event.installments ?? undefined,
        previous: previous.get(event.id),
        type: 'TERM_CHANGE',
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
