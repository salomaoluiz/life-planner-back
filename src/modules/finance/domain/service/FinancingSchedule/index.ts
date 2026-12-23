export type FinancingMode = 'REDUCE_INSTALLMENT' | 'REDUCE_TERM';
export type FinancingRateUnit = 'MONTH' | 'YEAR';
export type FinancingTermKind = 'FIXED_INSTALLMENT' | 'SAC';
export interface ScheduleFinancing {
  feesTotal: number;
  // Spec 171: cents, the fixed installment of a FIXED_INSTALLMENT financing.
  installmentAmount?: null | number;
  installments: number;
  mode: FinancingMode;
  principal: number;
  rateUnit: FinancingRateUnit;
  rateValue: number;
  // `YYYY-MM`
  startMonth: string;
  // Spec 171: SAC (default) or a fixed installment amount.
  termKind?: FinancingTermKind;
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
  // Spec 171 FR 7: the fixed installment does not cover interest + fees in an upcoming month.
  belowMinimum: boolean;
  interestPaid: number;
  interestToPay: number;
  lastMonth: null | string;
  // Spec 171 FR 5, 7: interest + fees + 1 cent on the balance of the first month using the fixed amount (null in SAC).
  minimumInstallment: null | number;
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
  // Spec 171: the fixed installment in force this month (null: SAC).
  installmentAmount: null | number;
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
  | { date: string; id: string; installmentAmount: number; kind: 'PAYMENT_CHANGE' }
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
// Spec 171 FR 5, 7: a fixed installment schedule stops here.
export const FIXED_MAX_MONTHS = 600;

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

// Spec 171 FR 5: the smallest fixed installment that amortizes at least one cent in the first month.
export function minimumInstallmentOf(balance: number, feesTotal: number, rate: number): number {
  return Math.round(balance * rate) + feesTotal + 1;
}
// Spec 171 FR 4: months until `balance` reaches 0 paying `amount` every month (`limit` when it never does).
export function monthsToPayOff(
  balance: number,
  rate: number,
  amount: number,
  feesTotal: number,
  limit: number = MAX_MONTHS,
): number {
  let open = balance;
  let count = 0;

  while (open > 0 && count < limit) {
    const interest = Math.round(open * rate);
    const amortization = Math.min(open, Math.max(0, amount - interest - feesTotal));

    open -= amortization;
    count += 1;
  }

  return count;
}
// Spec 171 FR 10: the new fixed amount that keeps the end month, rounded up to the cent.
export function reducedInstallmentAmount(
  balance: number,
  rate: number,
  months: number,
  feesTotal: number,
): number {
  const base = rate === 0 ? balance / months : (balance * rate) / (1 - Math.pow(1 + rate, -months));

  return Math.ceil(base + feesTotal - 1e-6);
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
  // Spec 171 FR 4, 11: the fixed installment in force (null: SAC), moved by PAYMENT_CHANGE / TERM_CHANGE events.
  let fixedAmount: null | number =
    financing.termKind === 'FIXED_INSTALLMENT' ? (financing.installmentAmount ?? null) : null;
  let month = financing.startMonth;

  function applyChange(event: ScheduleEvent): void {
    if (event.kind === 'TERM_CHANGE') {
      remaining = event.installments;
      fixedAmortization = null;
      fixedAmount = null;
    } else if (event.kind === 'PAYMENT_CHANGE') {
      fixedAmount = event.installmentAmount;
      fixedAmortization = null;
    }
  }

  while (
    balance > 0 &&
    months.length < MAX_MONTHS &&
    !(fixedAmount !== null && months.length >= FIXED_MAX_MONTHS)
  ) {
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
        applyChange(event);
      }
    }
    remaining = Math.max(remaining, 1);

    const number = monthsBetween(financing.startMonth, month) + 1;
    const opening = balance;
    const interest = Math.round(opening * rate);
    const fees = financing.feesTotal;
    const fixed = fixedAmount;
    let amortization: number;

    if (fixed !== null) {
      amortization = Math.min(opening, Math.max(0, fixed - interest - fees));
    } else if (remaining > 1) {
      amortization = Math.min(
        opening,
        fixedAmortization ?? Math.max(1, Math.round(opening / remaining)),
      );
    } else {
      amortization = opening;
    }

    const installment = amortization + interest + fees;
    // A fixed installment has no input N: it is the months the amount needs to pay the balance off.
    const startRemaining =
      fixed !== null ? monthsToPayOff(opening, rate, fixed, fees, FIXED_MAX_MONTHS) : remaining;
    const total = number - 1 + startRemaining;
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

    if (extra > 0 && balance > 0 && fixed !== null) {
      // Spec 171 FR 6, 10: the extra shortens the term (the amount is kept), unless an extra payment asks to
      // reduce the installment: the new amount ends the financing in the month it would have ended.
      const extraMode = [...payments]
        .reverse()
        .find((payment) => payment.extra && payment.mode)?.mode;

      if (extraMode === 'REDUCE_INSTALLMENT') {
        const left = monthsToPayOff(balance + extra, rate, fixed, fees, FIXED_MAX_MONTHS);

        if (left > 0) {
          fixedAmount = reducedInstallmentAmount(balance, rate, left, fees);
        }
      }
    } else if (extra > 0 && balance > 0) {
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
        applyChange(event);
      }
    }

    months.push({
      adjustments,
      amortization,
      balanceAfter: balance,
      fees,
      installment,
      installmentAmount: fixed,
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
  const offending = upcoming.find(
    (row) => row.installmentAmount !== null && row.installmentAmount <= row.interest + row.fees,
  );
  const reference = offending ?? (next && next.installmentAmount !== null ? next : undefined);

  return {
    amortizedTotal: Math.max(0, sum(months.map((row) => row.paid?.principal ?? 0))),
    balance: balanceNow,
    belowMinimum: offending !== undefined,
    interestPaid: sum(months.map((row) => row.paid?.interest ?? 0)),
    interestToPay: sum(upcoming.map((row) => row.interest)),
    lastMonth: lastRow?.month ?? null,
    minimumInstallment: reference ? reference.interest + reference.fees + 1 : null,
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
