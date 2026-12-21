import { UnprocessableEntityException } from '@nestjs/common';

import { INT4_MAX } from '@finance/application/dto/FinanceCommon';
import {
  addMonths,
  computeSchedule,
  equivalentRate,
  FinancingMode,
  FinancingRateUnit,
  FinancingSchedule,
  installmentsFromAmortization,
  monthlyRate,
  monthsBetween,
  ScheduleRow,
} from '@finance/domain/service/FinancingSchedule';

export interface FinancingFormValues {
  amortizationMode: FinancingMode;
  feesTotal: number;
  installments?: number;
  monthlyAmortization?: number;
  principal: number;
  rateUnit: FinancingRateUnit;
  rateValue: number;
  startMonth: string;
}
export interface FinancingPreview {
  equivalentRate: number;
  firstInstallment: number;
  installments: number;
  interestTotal: number;
  lastInstallment: number;
  lastMonth: string;
  monthlyAmortization: number;
  monthlyRate: number;
  rows: ScheduleRow[];
}

export function financingError(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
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
// Spec 167: the projected schedule of a form, as if every installment is paid exactly from `startMonth`.
export function previewOf(values: FinancingFormValues): FinancingPreview {
  const schedule = projectSchedule(values);
  const rows = schedule.months;
  const first = rows[0];
  const last = rows[rows.length - 1];

  return {
    equivalentRate: round4(equivalentRate(values.rateValue, values.rateUnit)),
    firstInstallment: first.installment,
    installments: resolveInstallments(values),
    interestTotal: rows.reduce((total, row) => total + row.interest, 0),
    lastInstallment: last.installment,
    lastMonth: last.month,
    monthlyAmortization: first.amortization,
    monthlyRate: round4(monthlyRate(values.rateValue, values.rateUnit) * 100),
    rows: rows.length <= 5 ? rows : [...rows.slice(0, 4), last],
  };
}
export function projectSchedule(values: FinancingFormValues): FinancingSchedule {
  const installments = resolveInstallments(values);
  const schedule = computeSchedule({
    currentMonth: values.startMonth,
    events: [],
    financing: {
      feesTotal: values.feesTotal,
      installments,
      mode: values.amortizationMode,
      principal: values.principal,
      rateUnit: values.rateUnit,
      rateValue: values.rateValue,
      startMonth: values.startMonth,
    },
    payments: [],
  });

  // An installment must fit the integer cents of a transaction and of an inbox item.
  if (schedule.months.some((row) => row.installment > INT4_MAX)) {
    throw financingError('FINANCING_TERM_INVALID', 'An installment is too large');
  }

  return schedule;
}
export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
// The month `count` after the current one (FR 14 helpers keep it in one place).
export function nextMonth(month: string): string {
  return addMonths(month, 1);
}
