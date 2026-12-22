export type FinancingMode = 'REDUCE_INSTALLMENT' | 'REDUCE_TERM';
export type FinancingRateUnit = 'MONTH' | 'YEAR';
export interface ScheduleFinancing {
  feesTotal: number;
  installments: number;
  mode: FinancingMode;
  principal: number;
  rateUnit: FinancingRateUnit;
  rateValue: number;
  // `YYYY-MM`
  startMonth: string;
}
// A paid row linked to the financing (`month` = its financing month) or an extra payment (`month` = month of its date).
export interface ComputeScheduleInput {
  currentMonth: string;
  events: ScheduleEvent[];
  financing: ScheduleFinancing;
  payments: SchedulePayment[];
}
export interface FinancingSchedule {
  amortizedTotal: number;
  balance: number;
  interestPaid: number;
  interestToPay: number;
  lastMonth: null | string;
  months: MonthResult[];
  // The first month from the current one whose installment is not settled: the "next installment".
  next: MonthResult | null;
  overpaid: number;
  paidOffMonth: null | string;
  percentPaidBp: number;
  remaining: number;
}
export interface MonthPaid {
  amount: number;
  extra: number;
  fees: number;
  interest: number;
  principal: number;
}
export interface MonthResult extends ScheduleRow {
  // Balance adjustments dated in this month: what the bank said minus what the schedule had.
  adjustments: { difference: number; id: string }[];
  opening: number;
  // null: no payment applied yet (projected, or unpaid when the month is past).
  paid: MonthPaid | null;
  // Installments left at the start of the month, counting it.
  remaining: number;
  // The month's installment was paid (a recorded installment row), whatever the amount.
  settled: boolean;
  // Installments of the whole financing as known at this month (`number - 1 + remaining`).
  total: number;
  unpaid: boolean;
}
export type ScheduleEvent =
  | { balance: number; date: string; id: string; kind: 'BALANCE_ADJUSTMENT' }
  | { date: string; id: string; installments: number; kind: 'TERM_CHANGE' };
export interface SchedulePayment {
  amount: number;
  // An extra payment (an EXTRA_PAYMENT event row) never settles the month's installment.
  extra?: boolean;
  // Only an extra payment carries its own mode; the rest follows the financing default.
  mode?: FinancingMode;
  month: string;
}
export interface ScheduleRow {
  amortization: number;
  balanceAfter: number;
  fees: number;
  installment: number;
  interest: number;
  month: string;
  number: number;
}

const MAX_MONTHS = 1200;

export function monthlyRate(value: number, unit: FinancingRateUnit): number {
  return unit === 'MONTH' ? value / 100 : Math.pow(1 + value / 100, 1 / 12) - 1;
}
// Percent in the other unit (MONTH → per year, YEAR → per month), for display.
export function addMonths(month: string, count: number): string {
  const [year, mon] = month.split('-').map(Number);
  const index = year * 12 + (mon - 1) + count;

  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}
export function equivalentRate(value: number, unit: FinancingRateUnit): number {
  return unit === 'MONTH'
    ? (Math.pow(1 + value / 100, 12) - 1) * 100
    : monthlyRate(value, 'YEAR') * 100;
}
export function monthsBetween(from: string, to: string): number {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);

  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}
// A short month uses its last day.
export function paymentDateOf(month: string, day: number): string {
  const [year, mon] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();

  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}
// Number of installments from the monthly amortization (FR 1).
export function installmentsFromAmortization(
  principal: number,
  monthlyAmortization: number,
): number {
  return Math.ceil(principal / monthlyAmortization);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// Spec 167 FR 6-12: the SAC schedule, month by month from `startMonth`, over the real payments and events.
export function computeSchedule(input: ComputeScheduleInput): FinancingSchedule {
  const { currentMonth, financing } = input;
  const rate = monthlyRate(financing.rateValue, financing.rateUnit);
  const paymentsByMonth = new Map<string, SchedulePayment[]>();
  const eventsByMonth = new Map<string, ScheduleEvent[]>();

  for (const payment of input.payments) {
    paymentsByMonth.set(payment.month, [...(paymentsByMonth.get(payment.month) ?? []), payment]);
  }
  for (const event of [...input.events].sort((a, b) => a.date.localeCompare(b.date))) {
    const month =
      event.date.slice(0, 7) < financing.startMonth ? financing.startMonth : event.date.slice(0, 7);
    eventsByMonth.set(month, [...(eventsByMonth.get(month) ?? []), event]);
  }

  const months: MonthResult[] = [];
  let balance = financing.principal;
  let remaining = financing.installments;
  let overpaid = 0;
  // REDUCE_TERM keeps the amortization it had (FR 19) until a recalculation resets it.
  let fixedAmortization: null | number = null;
  let month = financing.startMonth;

  while (balance > 0 && months.length < MAX_MONTHS) {
    const events = eventsByMonth.get(month) ?? [];
    const payments = paymentsByMonth.get(month) ?? [];
    const regular = sum(
      payments.filter((payment) => !payment.extra).map((payment) => payment.amount),
    );
    const extras = sum(
      payments.filter((payment) => payment.extra).map((payment) => payment.amount),
    );
    const actual = regular + extras;
    const settled = regular > 0;
    const projectable = month >= currentMonth;
    const termAtStart = projectable && !settled;

    // A term change with the month's installment still unpaid applies to that installment (FR 22).
    if (termAtStart) {
      for (const event of events) {
        if (event.kind === 'TERM_CHANGE') {
          remaining = event.installments;
          fixedAmortization = null;
        }
      }
    }
    remaining = Math.max(remaining, 1);

    const number = monthsBetween(financing.startMonth, month) + 1;
    const opening = balance;
    const interest = Math.round(opening * rate);
    const amortization =
      remaining > 1
        ? Math.min(opening, fixedAmortization ?? Math.max(1, Math.round(opening / remaining)))
        : opening;
    const fees = financing.feesTotal;
    const installment = amortization + interest + fees;
    const total = number - 1 + remaining;
    const startRemaining = remaining;
    const projected = projectable && !settled ? installment : 0;
    const applied = actual + projected;
    const paidFees = Math.min(applied, fees);
    const paidInterest = Math.min(applied - paidFees, interest);
    const rawPrincipal = applied - paidFees - paidInterest;
    const principal = Math.min(rawPrincipal, opening);

    overpaid += rawPrincipal - principal;

    const extra = actual > 0 ? Math.max(0, principal - amortization) : 0;
    const adjustments: MonthResult['adjustments'] = [];

    balance = opening - principal + (interest - paidInterest);
    remaining = Math.max(remaining - 1, 0);

    if (extra > 0 && balance > 0) {
      const mode = [...payments].reverse().find((payment) => payment.mode)?.mode ?? financing.mode;

      if (mode === 'REDUCE_TERM') {
        fixedAmortization = Math.max(amortization, 1);
        remaining = Math.ceil(balance / fixedAmortization);
      } else {
        fixedAmortization = null;
      }
    }
    for (const event of events) {
      if (event.kind === 'BALANCE_ADJUSTMENT') {
        adjustments.push({ difference: Math.max(event.balance, 0) - balance, id: event.id });
        balance = Math.max(event.balance, 0);
        fixedAmortization = null;
      } else if (!termAtStart) {
        remaining = event.installments;
        fixedAmortization = null;
      }
    }

    months.push({
      adjustments,
      amortization,
      balanceAfter: balance,
      fees,
      installment,
      interest,
      month,
      number,
      opening,
      paid:
        actual > 0
          ? { amount: actual, extra, fees: paidFees, interest: paidInterest, principal }
          : null,
      remaining: startRemaining,
      settled,
      total,
      unpaid: !settled && !projectable,
    });
    month = addMonths(month, 1);
  }

  const next = months.find((row) => row.month >= currentMonth && !row.settled) ?? null;
  const lastRow = months[months.length - 1];
  const balanceNow = next ? next.opening : 0;
  const upcoming = next ? months.filter((row) => row.month >= next.month) : [];

  return {
    amortizedTotal: Math.max(0, sum(months.map((row) => row.paid?.principal ?? 0))),
    balance: balanceNow,
    interestPaid: sum(months.map((row) => row.paid?.interest ?? 0)),
    interestToPay: sum(upcoming.map((row) => row.interest)),
    lastMonth: lastRow?.month ?? null,
    months,
    next,
    overpaid,
    paidOffMonth: next || !lastRow ? null : lastRow.month,
    percentPaidBp: Math.max(
      0,
      Math.min(
        10000,
        Math.round((1 - balanceNow / Math.max(financing.principal, balanceNow)) * 10000),
      ),
    ),
    remaining: upcoming.length,
  };
}
