import { UnprocessableEntityException } from '@nestjs/common';

import { INT4_MAX } from '@finance/application/dto/FinanceCommon';
import {
  addMonths,
  computeSchedule,
  equivalentRate,
  FinancingMode,
  FinancingRateUnit,
  FinancingSchedule,
  FinancingTermKind,
  installmentsFromAmortization,
  minimumInstallmentOf,
  monthlyRate,
  monthsBetween,
  ScheduleRow,
} from '@finance/domain/service/FinancingSchedule';

export interface FinancingFormValues {
  amortizationMode: FinancingMode;
  feesTotal: number;
  installmentAmount?: number;
  installments?: number;
  monthlyAmortization?: number;
  principal: number;
  rateUnit: FinancingRateUnit;
  rateValue: number;
  startMonth: string;
}
export interface FinancingPreview {
  amortizationFirst: number;
  amortizationNextToLast: number;
  belowMinimum: boolean;
  equivalentRate: number;
  firstInstallment: number;
  installmentAmount: null | number;
  installments: number;
  interestTotal: number;
  lastInstallment: number;
  lastMonth: string;
  minimumInstallment: null | number;
  monthlyAmortization: number;
  monthlyRate: number;
  rows: ScheduleRow[];
  sacComparison: { firstInstallment: number; interestTotal: number } | null;
  termKind: FinancingTermKind;
}
// The schedule of a form plus the term it ends up with (spec 171 FR 1-2).
export interface FinancingProjection {
  installmentAmount: null | number;
  // SAC: the number of installments; fixed installment: the months computed from the amount.
  installments: number;
  schedule: FinancingSchedule;
  termKind: FinancingTermKind;
}
export interface TermFields {
  installmentAmount?: number;
  installments?: number;
  monthlyAmortization?: number;
}

export function financingError(
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422, ...extra });
}
// Spec 171 FR 1: at most one of the three term fields (exactly one when `required`).
export function assertTermFields(values: TermFields, required: boolean): void {
  const sent = [values.installments, values.monthlyAmortization, values.installmentAmount].filter(
    (value) => value !== undefined,
  ).length;

  if (sent > 1 || (required && sent === 0)) {
    throw financingError(
      'FINANCING_TERM_INVALID',
      'Send exactly one of installments, monthlyAmortization or installmentAmount',
    );
  }
}
// Spec 167 FR 1: `installments`, or derived from the monthly amortization (at most 600).
export function resolveInstallments(
  values: Pick<FinancingFormValues, 'installments' | 'monthlyAmortization' | 'principal'>,
): number {
  const installments =
    values.installments ??
    installmentsFromAmortization(values.principal, values.monthlyAmortization as number);

  if (installments < 1 || installments > 600) {
    throw financingError(
      'FINANCING_TERM_INVALID',
      'The term must be between 1 and 600 installments',
    );
  }

  return installments;
}
// Spec 167 FR 1: not more than 12 months before the current month nor more than 24 after.
export function assertStartMonth(startMonth: string, today: string): void {
  const distance = monthsBetween(today.slice(0, 7), startMonth);

  if (distance < -12 || distance > 24) {
    throw financingError('FINANCING_TERM_INVALID', 'The first installment month is out of range');
  }
}
// Spec 171 FR 5: the smallest accepted fixed installment of a form (interest + fees of the 1st month + 1 cent).
export function minimumOf(
  values: Pick<FinancingFormValues, 'feesTotal' | 'principal' | 'rateUnit' | 'rateValue'>,
): number {
  return minimumInstallmentOf(
    values.principal,
    values.feesTotal,
    monthlyRate(values.rateValue, values.rateUnit),
  );
}
// Spec 167: the projected schedule of a form, as if every installment is paid exactly from `startMonth`.
export function projectSchedule(values: FinancingFormValues): FinancingProjection {
  const fixed = values.installmentAmount;
  const installments = fixed === undefined ? resolveInstallments(values) : 1;

  if (fixed !== undefined) {
    const minimum = minimumOf(values);

    if (fixed < minimum) {
      throw financingError(
        'FINANCING_INSTALLMENT_TOO_LOW',
        'The installment does not cover the interest and fees of the first month',
        { minimum },
      );
    }
  }

  const schedule = computeSchedule({
    currentMonth: values.startMonth,
    events: [],
    financing: {
      feesTotal: values.feesTotal,
      installmentAmount: fixed ?? null,
      installments,
      mode: values.amortizationMode,
      principal: values.principal,
      rateUnit: values.rateUnit,
      rateValue: values.rateValue,
      startMonth: values.startMonth,
      termKind: fixed === undefined ? 'SAC' : 'FIXED_INSTALLMENT',
    },
    payments: [],
  });
  const last = schedule.months[schedule.months.length - 1];

  if (fixed !== undefined && last.balanceAfter > 0) {
    throw financingError(
      'FINANCING_TERM_INVALID',
      'The term must be between 1 and 600 installments',
    );
  }
  // An installment must fit the integer cents of a transaction and of an inbox item.
  if (schedule.months.some((row) => row.installment > INT4_MAX)) {
    throw financingError('FINANCING_TERM_INVALID', 'An installment is too large');
  }

  return {
    installmentAmount: fixed ?? null,
    installments: fixed === undefined ? installments : schedule.months.length,
    schedule,
    termKind: fixed === undefined ? 'SAC' : 'FIXED_INSTALLMENT',
  };
}
// Spec 167: the preview of a form; spec 171: also the fixed installment variant (200 with `belowMinimum`).
export function previewOf(values: FinancingFormValues): FinancingPreview {
  const base = {
    equivalentRate: round4(equivalentRate(values.rateValue, values.rateUnit)),
    monthlyRate: round4(monthlyRate(values.rateValue, values.rateUnit) * 100),
  };

  if (values.installmentAmount !== undefined && values.installmentAmount < minimumOf(values)) {
    return {
      ...base,
      amortizationFirst: 0,
      amortizationNextToLast: 0,
      belowMinimum: true,
      firstInstallment: 0,
      installmentAmount: values.installmentAmount,
      installments: 0,
      interestTotal: 0,
      lastInstallment: 0,
      lastMonth: values.startMonth,
      minimumInstallment: minimumOf(values),
      monthlyAmortization: 0,
      rows: [],
      sacComparison: null,
      termKind: 'FIXED_INSTALLMENT',
    };
  }

  const projection = projectSchedule(values);
  const rows = projection.schedule.months;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const fixed = projection.termKind === 'FIXED_INSTALLMENT';
  const interestTotal = rows.reduce((total, row) => total + row.interest, 0);
  let sacComparison: FinancingPreview['sacComparison'] = null;

  if (fixed) {
    const sac = computeSchedule({
      currentMonth: values.startMonth,
      events: [],
      financing: {
        feesTotal: values.feesTotal,
        installments: rows.length,
        mode: values.amortizationMode,
        principal: values.principal,
        rateUnit: values.rateUnit,
        rateValue: values.rateValue,
        startMonth: values.startMonth,
      },
      payments: [],
    });

    sacComparison = {
      firstInstallment: sac.months[0].installment,
      interestTotal: sac.months.reduce((total, row) => total + row.interest, 0),
    };
  }

  return {
    ...base,
    amortizationFirst: first.amortization,
    amortizationNextToLast: (rows[rows.length - 2] ?? first).amortization,
    belowMinimum: false,
    firstInstallment: first.installment,
    installmentAmount: projection.installmentAmount,
    installments: projection.installments,
    interestTotal,
    lastInstallment: last.installment,
    lastMonth: last.month,
    minimumInstallment: fixed ? minimumOf(values) : null,
    monthlyAmortization: first.amortization,
    rows: previewRows(rows, fixed, last),
    sacComparison,
    termKind: projection.termKind,
  };
}
export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
// The month `count` after the current one (FR 14 helpers keep it in one place).
export function nextMonth(month: string): string {
  return addMonths(month, 1);
}

function previewRows<T>(rows: T[], fixed: boolean, last: T): T[] {
  if (fixed) return rows.length <= 6 ? rows : [...rows.slice(0, 4), ...rows.slice(-2)];
  return rows.length <= 5 ? rows : [...rows.slice(0, 4), last];
}
