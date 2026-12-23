import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CalendarDateApiSchema,
  IconApiSchema,
  IconColorApiSchema,
  NameApiSchema,
  NotesApiSchema,
  OwnerIdApiSchema,
  OwnerTypeApiSchema,
  ValueApiSchema,
} from '@api/finance/v1/dto/finance-fields';

const ModeApiSchema = z.enum(['REDUCE_INSTALLMENT', 'REDUCE_TERM']);
const RateUnitApiSchema = z.enum(['MONTH', 'YEAR']);
const TermKindApiSchema = z.enum(['FIXED_INSTALLMENT', 'SAC']);
const MonthApiSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const FeeApiSchema = z.object({ amount: ValueApiSchema, name: z.string().trim().min(1).max(40) });

// Spec 167 FR 1, 171 FR 1: the form of a financing; exactly one of installments / monthlyAmortization / installmentAmount.
// The term rules and rate limits are checked by the use cases.
const FormShape = {
  accountId: z.uuid(),
  amortizationMode: ModeApiSchema.optional(),
  categoryId: z.uuid(),
  color: IconColorApiSchema.nullish(),
  fees: z.array(FeeApiSchema).max(10).optional(),
  icon: IconApiSchema.nullish(),
  installmentAmount: z.number().int().optional(),
  installments: z.number().int().optional(),
  monthlyAmortization: z.number().int().optional(),
  name: NameApiSchema,
  notes: NotesApiSchema.optional(),
  paymentDay: z.number().int(),
  principal: z.number().int(),
  rateUnit: RateUnitApiSchema,
  rateValue: z.number(),
  startMonth: MonthApiSchema,
};

export const CreateFinancingApiSchema = z.strictObject({
  ...FormShape,
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
});
export const PreviewFinancingApiSchema = CreateFinancingApiSchema;
export const UpdateFinancingApiSchema = z.strictObject({
  accountId: FormShape.accountId.optional(),
  amortizationMode: ModeApiSchema.optional(),
  archived: z.boolean().optional(),
  categoryId: FormShape.categoryId.optional(),
  color: FormShape.color,
  fees: FormShape.fees,
  icon: FormShape.icon,
  installmentAmount: FormShape.installmentAmount,
  installments: FormShape.installments,
  monthlyAmortization: FormShape.monthlyAmortization,
  name: FormShape.name.optional(),
  notes: FormShape.notes,
  paymentDay: FormShape.paymentDay.optional(),
  principal: FormShape.principal.optional(),
  rateUnit: FormShape.rateUnit.optional(),
  rateValue: FormShape.rateValue.optional(),
  startMonth: FormShape.startMonth.optional(),
});
export const SimulateFinancingApiSchema = z.strictObject({
  amount: ValueApiSchema,
  mode: ModeApiSchema.optional(),
});
export const AmortizeFinancingApiSchema = z.strictObject({
  accountId: z.uuid().optional(),
  amount: ValueApiSchema,
  date: CalendarDateApiSchema,
  mode: ModeApiSchema.optional(),
});
export const AdjustFinancingBalanceApiSchema = z.strictObject({
  balance: z.number().int().min(0),
  date: CalendarDateApiSchema,
});
// Spec 171 FR 11: exactly one of the three (422 FINANCING_TERM_INVALID otherwise).
export const ChangeFinancingTermApiSchema = z.strictObject({
  installmentAmount: FormShape.installmentAmount,
  installments: FormShape.installments,
  monthlyAmortization: FormShape.monthlyAmortization,
});

const ScheduleRowApiSchema = z.object({
  amortization: z.number().int(),
  balanceAfter: z.number().int(),
  fees: z.number().int(),
  installment: z.number().int(),
  interest: z.number().int(),
  month: MonthApiSchema,
  number: z.number().int(),
});
const CurrentApiSchema = z.object({
  amortization: z.number().int(),
  fees: z.number().int(),
  inboxItemId: z.uuid().nullable(),
  installment: z.number().int(),
  interest: z.number().int(),
  month: MonthApiSchema,
  state: z.enum(['DISCARDED', 'OPEN', 'OVERDUE', 'RECORDED']),
});
const SummaryShape = {
  accountId: z.uuid(),
  amortizedTotal: z.number().int(),
  balance: z.number().int(),
  // Spec 171 FR 7: the fixed installment does not cover interest + fees.
  belowMinimum: z.boolean(),
  categoryId: z.uuid(),
  color: z.string().nullable(),
  current: CurrentApiSchema.nullable(),
  equivalentRate: z.number(),
  feesTotal: z.number().int(),
  icon: z.string().nullable(),
  id: z.uuid(),
  // Spec 171: the fixed installment in force (null for SAC).
  installmentAmount: z.number().int().nullable(),
  interestPaid: z.number().int(),
  lastMonth: MonthApiSchema.nullable(),
  minimumInstallment: z.number().int().nullable(),
  mode: ModeApiSchema,
  monthlyRate: z.number(),
  name: z.string(),
  owner: OwnerTypeApiSchema,
  ownerId: OwnerIdApiSchema,
  paidOffMonth: MonthApiSchema.nullable(),
  paymentDay: z.number().int(),
  percentPaidBp: z.number().int(),
  principal: z.number().int(),
  rateUnit: RateUnitApiSchema,
  rateValue: z.number(),
  remainingInstallments: z.number().int(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'PAID_OFF']),
  termKind: TermKindApiSchema,
};

export const FinancingSummaryApiSchema = z.object(SummaryShape);
export const FinancingDetailApiSchema = z.object({
  ...SummaryShape,
  createdAt: z.iso.datetime(),
  fees: z.array(z.object({ amount: z.number().int(), id: z.uuid(), name: z.string() })),
  installments: z.number().int(),
  interestToPay: z.number().int(),
  next: ScheduleRowApiSchema.nullable(),
  notes: z.string().nullable(),
  overpaid: z.number().int(),
  startMonth: MonthApiSchema,
});
const HistoryItemApiSchema = z.object({
  amortization: z.number().int().optional(),
  amount: z.number().int().optional(),
  date: CalendarDateApiSchema,
  difference: z.number().int().optional(),
  extra: z.number().int().optional(),
  id: z.uuid(),
  installmentAmount: z.number().int().optional(),
  installments: z.number().int().optional(),
  interest: z.number().int().optional(),
  mode: ModeApiSchema.optional(),
  previous: z
    .object({
      installmentAmount: z.number().int().optional(),
      installments: z.number().int().optional(),
      termKind: TermKindApiSchema,
    })
    .optional(),
  transactionId: z.uuid().optional(),
  type: z.enum([
    'BALANCE_ADJUSTMENT',
    'EXTRA_PAYMENT',
    'INSTALLMENT',
    'PAYMENT_CHANGE',
    'TERM_CHANGE',
  ]),
});
const HistoryPageApiSchema = z.object({
  items: z.array(HistoryItemApiSchema),
  nextCursor: z.string().nullable(),
});
export const FinancingListApiSchema = z.object({
  items: z.array(FinancingSummaryApiSchema),
  totals: z.object({
    balance: z.number().int(),
    interestPaidYear: z.number().int(),
    nextInstallments: z.number().int(),
  }),
});
export const FinancingDetailResponseApiSchema = z.object({
  financing: FinancingDetailApiSchema,
  history: HistoryPageApiSchema,
  schedule: z.array(ScheduleRowApiSchema),
});
export const FinancingPreviewApiSchema = z.object({
  amortizationFirst: z.number().int(),
  amortizationNextToLast: z.number().int(),
  belowMinimum: z.boolean(),
  equivalentRate: z.number(),
  firstInstallment: z.number().int(),
  installmentAmount: z.number().int().nullable(),
  installments: z.number().int(),
  interestTotal: z.number().int(),
  lastInstallment: z.number().int(),
  lastMonth: MonthApiSchema,
  minimumInstallment: z.number().int().nullable(),
  monthlyAmortization: z.number().int(),
  monthlyRate: z.number(),
  rows: z.array(ScheduleRowApiSchema),
  sacComparison: z
    .object({ firstInstallment: z.number().int(), interestTotal: z.number().int() })
    .nullable(),
  termKind: TermKindApiSchema,
});
export const FinancingSimulationApiSchema = z.object({
  balance: z.number().int(),
  installmentAmount: z.number().int().nullable(),
  installments: z.number().int(),
  interestSaved: z.number().int(),
  lastMonth: MonthApiSchema.nullable(),
  // Spec 171 FR 9: amortization of the month after the simulated change.
  nextAmortization: z.number().int(),
  nextInstallment: z.number().int(),
});
export const FinancingAmortizationApiSchema = z.object({
  financing: FinancingDetailApiSchema,
  transactionId: z.uuid(),
});
export const FinancingHistoryResponseApiSchema = HistoryPageApiSchema;

export type CreateFinancingApi = z.infer<typeof CreateFinancingApiSchema>;
export type FinancingDetailApi = z.infer<typeof FinancingDetailApiSchema>;
export type FinancingHistoryPageApi = z.infer<typeof HistoryPageApiSchema>;
export type FinancingSummaryApi = z.infer<typeof FinancingSummaryApiSchema>;
export type ScheduleRowApi = z.infer<typeof ScheduleRowApiSchema>;

export class AdjustFinancingBalanceBody extends createZodDto(AdjustFinancingBalanceApiSchema) {}
export class AmortizeFinancingBody extends createZodDto(AmortizeFinancingApiSchema) {}
export class ChangeFinancingTermBody extends createZodDto(ChangeFinancingTermApiSchema) {}
export class CreateFinancingBody extends createZodDto(CreateFinancingApiSchema) {}
export class FinancingAmortizationOutput extends createZodDto(FinancingAmortizationApiSchema) {}
export class FinancingDetailOutput extends createZodDto(FinancingDetailApiSchema) {}
export class FinancingDetailResponseOutput extends createZodDto(FinancingDetailResponseApiSchema) {}
export class FinancingHistoryOutput extends createZodDto(FinancingHistoryResponseApiSchema) {}
export class FinancingListOutput extends createZodDto(FinancingListApiSchema) {}
export class FinancingPreviewOutput extends createZodDto(FinancingPreviewApiSchema) {}
export class FinancingSimulationOutput extends createZodDto(FinancingSimulationApiSchema) {}
export class PreviewFinancingBody extends createZodDto(PreviewFinancingApiSchema) {}
export class SimulateFinancingBody extends createZodDto(SimulateFinancingApiSchema) {}
export class UpdateFinancingBody extends createZodDto(UpdateFinancingApiSchema) {}
