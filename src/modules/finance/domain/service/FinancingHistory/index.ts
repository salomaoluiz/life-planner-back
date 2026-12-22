import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { FinancingPaymentRow } from '@finance/domain/repository';
import { FinancingMode, FinancingSchedule } from '@finance/domain/service/FinancingSchedule';

export interface FinancingHistoryItem {
  amortization?: number;
  amount?: number;
  date: string;
  difference?: number;
  extra?: number;
  id: string;
  installments?: number;
  interest?: number;
  mode?: FinancingMode;
  transactionId?: string;
  type: 'BALANCE_ADJUSTMENT' | 'EXTRA_PAYMENT' | 'INSTALLMENT' | 'TERM_CHANGE';
}

export const FINANCING_HISTORY_PAGE = 30;

// Spec 167 FR 30: "Pagamentos feitos", newest first (date, then id). An installment carries the interest /
// amortization split the schedule computed for its month.
export function buildFinancingHistory(params: {
  events: FinancingEventEntity[];
  payments: FinancingPaymentRow[];
  schedule: FinancingSchedule;
}): FinancingHistoryItem[] {
  const { events, payments, schedule } = params;
  const items: FinancingHistoryItem[] = [];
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
    } else {
      items.push({
        date: event.date,
        id: event.id,
        installments: event.installments ?? undefined,
        type: 'TERM_CHANGE',
      });
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
