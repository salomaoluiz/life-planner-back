import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  CalendarDateSchema,
  CurrencySchema,
  IconColorSchema,
  IconSchema,
  INT4_MAX,
  InvoiceMonthSchema,
  NotesSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
  ValueSchema,
} from '@finance/application/dto/FinanceCommon';

export const FINANCING_MAX_PRINCIPAL = 10000000000;
// Spec 171 FR 1: R$ 100.000.000,00 in cents.
export const FINANCING_MAX_INSTALLMENT_AMOUNT = 10000000000;
export const FinancingLocaleSchema = z.enum(['en-US', 'pt-BR']);
export const FinancingModeSchema = z.enum(['REDUCE_INSTALLMENT', 'REDUCE_TERM']);
export const FinancingStatusSchema = z.enum(['ACTIVE', 'PAID_OFF']);
const FinancingFeeSchema = z.object({
  amount: ValueSchema,
  name: z.string().trim().min(1).max(40),
});
const RateUnitSchema = z.enum(['MONTH', 'YEAR']);

// Spec 167 FR 1, 171 FR 1: the form of a financing. The term is exactly one of `installments`, `monthlyAmortization`
// or `installmentAmount` (checked by the use cases: 422 FINANCING_TERM_INVALID).
const FinancingFormShape = {
  accountId: z.string().min(1),
  // Default (use cases): REDUCE_INSTALLMENT for SAC, REDUCE_TERM for a fixed installment (spec 171 FR 10).
  amortizationMode: FinancingModeSchema.optional(),
  categoryId: z.string().min(1),
  color: IconColorSchema.nullish(),
  fees: z.array(FinancingFeeSchema).max(10).default([]),
  icon: IconSchema.nullish(),
  installmentAmount: z.number().int().min(1).max(FINANCING_MAX_INSTALLMENT_AMOUNT).optional(),
  installments: z.number().int().min(1).max(600).optional(),
  monthlyAmortization: z.number().int().min(1).max(INT4_MAX).optional(),
  name: z.string().trim().min(1).max(60),
  notes: NotesSchema.optional(),
  paymentDay: z.number().int().min(1).max(31),
  principal: z.number().int().min(1).max(FINANCING_MAX_PRINCIPAL),
  rateUnit: RateUnitSchema,
  rateValue: z.number().min(0).max(500),
  startMonth: InvoiceMonthSchema,
};
function refineForm(
  value: {
    rateUnit: string;
    rateValue: number;
  },
  ctx: z.RefinementCtx,
): void {
  if (value.rateUnit === 'MONTH' && value.rateValue > 20) {
    ctx.addIssue({
      code: 'custom',
      message: 'The monthly rate is at most 20',
      path: ['rateValue'],
    });
  }
  if (Math.abs(value.rateValue * 10000 - Math.round(value.rateValue * 10000)) > 1e-6) {
    ctx.addIssue({ code: 'custom', message: 'At most 4 decimals', path: ['rateValue'] });
  }
}

export const FinancingFormSchema = z.object(FinancingFormShape).superRefine(refineForm);
export type FinancingFormInput = z.input<typeof FinancingFormSchema>;

const ActorShape = {
  accessibleOwners: AccessibleOwnersSchema,
  locale: FinancingLocaleSchema.default('pt-BR'),
  today: CalendarDateSchema,
  userId: z.string().min(1),
};

export const CreateFinancingSchema = z
  .object({
    ...FinancingFormShape,
    ...ActorShape,
    owner: OwnerTypeSchema,
    ownerId: OwnerIdSchema,
  })
  .superRefine(refineForm);
export type CreateFinancingInput = z.input<typeof CreateFinancingSchema>;

export const PreviewFinancingSchema = z
  .object({
    ...FinancingFormShape,
    accessibleOwners: AccessibleOwnersSchema,
    owner: OwnerTypeSchema,
    ownerId: OwnerIdSchema,
    today: CalendarDateSchema,
  })
  .superRefine(refineForm);
export type PreviewFinancingInput = z.input<typeof PreviewFinancingSchema>;

export const UpdateFinancingSchema = z.object({
  ...ActorShape,
  accountId: FinancingFormShape.accountId.optional(),
  amortizationMode: FinancingModeSchema.optional(),
  archived: z.boolean().optional(),
  categoryId: FinancingFormShape.categoryId.optional(),
  color: FinancingFormShape.color,
  fees: z.array(FinancingFeeSchema).max(10).optional(),
  icon: FinancingFormShape.icon,
  id: z.string().min(1),
  installmentAmount: FinancingFormShape.installmentAmount,
  installments: FinancingFormShape.installments,
  monthlyAmortization: FinancingFormShape.monthlyAmortization,
  name: FinancingFormShape.name.optional(),
  notes: NotesSchema.optional(),
  paymentDay: FinancingFormShape.paymentDay.optional(),
  principal: FinancingFormShape.principal.optional(),
  rateUnit: RateUnitSchema.optional(),
  rateValue: FinancingFormShape.rateValue.optional(),
  startMonth: FinancingFormShape.startMonth.optional(),
});
export type UpdateFinancingInput = z.input<typeof UpdateFinancingSchema>;

export const FinancingScopeSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  id: z.string().min(1),
  today: CalendarDateSchema,
});
export type FinancingScopeInput = z.input<typeof FinancingScopeSchema>;

export const GetFinancingHistorySchema = FinancingScopeSchema.extend({
  cursor: z.string().regex(/^\d+$/).optional(),
});
export type GetFinancingHistoryInput = z.input<typeof GetFinancingHistorySchema>;

export const DeleteFinancingSchema = FinancingScopeSchema;
export type DeleteFinancingInput = z.input<typeof DeleteFinancingSchema>;

export const GetFinancingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ownerIds: z.array(z.string().min(1)).optional(),
  status: FinancingStatusSchema.default('ACTIVE'),
  today: CalendarDateSchema,
});
export type GetFinancingsInput = z.input<typeof GetFinancingsSchema>;

export const SimulateFinancingSchema = FinancingScopeSchema.extend({
  amount: ValueSchema,
  mode: FinancingModeSchema.optional(),
});
export type SimulateFinancingInput = z.input<typeof SimulateFinancingSchema>;

export const AmortizeFinancingSchema = FinancingScopeSchema.extend({
  accountId: z.string().min(1).optional(),
  amount: ValueSchema,
  currency: CurrencySchema.optional(),
  date: CalendarDateSchema,
  locale: FinancingLocaleSchema.default('pt-BR'),
  mode: FinancingModeSchema.optional(),
  userId: z.string().min(1),
});
export type AmortizeFinancingInput = z.input<typeof AmortizeFinancingSchema>;

export const AdjustFinancingBalanceSchema = FinancingScopeSchema.extend({
  balance: z.number().int().min(0).max(FINANCING_MAX_PRINCIPAL),
  date: CalendarDateSchema,
  locale: FinancingLocaleSchema.default('pt-BR'),
  userId: z.string().min(1),
});
export type AdjustFinancingBalanceInput = z.input<typeof AdjustFinancingBalanceSchema>;

// Spec 171 FR 11: exactly one of the three (checked by the use case: 422 FINANCING_TERM_INVALID).
export const ChangeFinancingTermSchema = FinancingScopeSchema.extend({
  installmentAmount: FinancingFormShape.installmentAmount,
  installments: FinancingFormShape.installments,
  locale: FinancingLocaleSchema.default('pt-BR'),
  monthlyAmortization: FinancingFormShape.monthlyAmortization,
  userId: z.string().min(1),
});
export type ChangeFinancingTermInput = z.input<typeof ChangeFinancingTermSchema>;

export const DeleteFinancingEventSchema = FinancingScopeSchema.extend({
  eventId: z.string().min(1),
  locale: FinancingLocaleSchema.default('pt-BR'),
});
export type DeleteFinancingEventInput = z.input<typeof DeleteFinancingEventSchema>;

// Recalculation after a write that changes a schedule (financing ids; unknown ids are ignored).
export const SyncFinancingItemsSchema = z.object({
  financingIds: z.array(z.string().min(1)),
  locale: FinancingLocaleSchema.optional(),
  today: CalendarDateSchema,
});
export type SyncFinancingItemsInput = z.input<typeof SyncFinancingItemsSchema>;

// The monthly job (no owners) and the safety materialization of reads (the readable owners).
export const MaterializeFinancingItemsSchema = z.object({
  owners: AccessibleOwnersSchema.optional(),
  today: CalendarDateSchema,
});
export type MaterializeFinancingItemsInput = z.input<typeof MaterializeFinancingItemsSchema>;
