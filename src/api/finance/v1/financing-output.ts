import {
  FinancingDetailApi,
  FinancingSummaryApi,
  ScheduleRowApi,
} from '@api/finance/v1/dto/financing.dto';
import { FinancingState } from '@finance/application/service/FinancingState';
import { FinanceInboxStatus } from '@finance/domain/enum';
import {
  equivalentRate,
  FinancingTermKind,
  monthlyRate,
} from '@finance/domain/service/FinancingSchedule';

export function toScheduleRows(state: FinancingState): ScheduleRowApi[] {
  const first = state.schedule.next?.month;

  return state.schedule.months
    .filter((row) => first !== undefined && row.month >= first)
    .map((row) => ({
      amortization: row.amortization,
      balanceAfter: row.balanceAfter,
      fees: row.fees,
      installment: row.installment,
      interest: row.interest,
      month: row.month,
      number: row.number,
    }));
}

// Spec 171: the term in force now (the next installment's, or the last month's once paid off).
function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
function termOf(state: FinancingState): {
  installmentAmount: null | number;
  termKind: FinancingTermKind;
} {
  const { financing, schedule } = state;
  const row = schedule.next ?? schedule.months[schedule.months.length - 1];
  const installmentAmount = row ? row.installmentAmount : financing.installmentAmount;

  return {
    installmentAmount,
    termKind: installmentAmount === null ? 'SAC' : 'FIXED_INSTALLMENT',
  };
}

// Spec 167 FR 29: the status pill of the current month.
export function toFinancingDetail(state: FinancingState, today: string): FinancingDetailApi {
  const { financing, schedule } = state;
  const next = schedule.next;

  return {
    ...toFinancingSummary(state, today),
    createdAt: financing.createdAt.toISOString(),
    fees: financing.fees.map((fee) => ({
      amount: fee.amount,
      id: fee.id as string,
      name: fee.name,
    })),
    installments: financing.installments,
    interestToPay: schedule.interestToPay,
    next: next
      ? {
          amortization: next.amortization,
          balanceAfter: next.balanceAfter,
          fees: next.fees,
          installment: next.installment,
          interest: next.interest,
          month: next.month,
          number: next.number,
        }
      : null,
    notes: financing.notes,
    overpaid: schedule.overpaid,
    startMonth: financing.startMonth,
  };
}
export function toFinancingSummary(state: FinancingState, today: string): FinancingSummaryApi {
  const { financing, schedule } = state;
  const term = termOf(state);

  return {
    accountId: financing.accountId,
    amortizedTotal: schedule.amortizedTotal,
    balance: schedule.balance,
    belowMinimum: schedule.belowMinimum,
    categoryId: financing.categoryId,
    color: financing.color,
    current: toCurrent(state, today),
    equivalentRate: round4(equivalentRate(financing.rateValue, financing.rateUnit)),
    feesTotal: financing.feesTotal,
    icon: financing.icon,
    id: financing.id,
    installmentAmount: term.installmentAmount,
    interestPaid: schedule.interestPaid,
    lastMonth: schedule.lastMonth,
    minimumInstallment: schedule.minimumInstallment,
    mode: financing.amortizationMode,
    monthlyRate: round4(monthlyRate(financing.rateValue, financing.rateUnit) * 100),
    name: financing.name,
    owner: financing.owner,
    ownerId: financing.ownerId,
    paidOffMonth: schedule.paidOffMonth,
    paymentDay: financing.paymentDay,
    percentPaidBp: schedule.percentPaidBp,
    principal: financing.principal,
    rateUnit: financing.rateUnit,
    rateValue: financing.rateValue,
    remainingInstallments: schedule.remaining,
    status: toStatus(state),
    termKind: term.termKind,
  };
}

function toCurrent(state: FinancingState, today: string): FinancingSummaryApi['current'] {
  const month = today.slice(0, 7);
  const row = state.schedule.months.find((entry) => entry.month === month);

  if (!row) {
    return null;
  }

  const item = state.item;
  let current: NonNullable<FinancingSummaryApi['current']>['state'] = 'RECORDED';

  if (item?.status === FinanceInboxStatus.OPEN) {
    current = item.date < today ? 'OVERDUE' : 'OPEN';
  } else if (item?.status === FinanceInboxStatus.DISCARDED) {
    current = 'DISCARDED';
  } else if (!row.settled) {
    current = 'OPEN';
  }

  return {
    amortization: row.amortization,
    fees: row.fees,
    inboxItemId: item?.id ?? null,
    installment: row.installment,
    interest: row.interest,
    month: row.month,
    state: current,
  };
}
function toStatus(state: FinancingState): FinancingSummaryApi['status'] {
  if (state.financing.archivedAt) {
    return 'ARCHIVED';
  }

  return state.schedule.next === null ? 'PAID_OFF' : 'ACTIVE';
}
