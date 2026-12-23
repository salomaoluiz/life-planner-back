import { z } from 'zod';

import { CalendarDateSchema, IdSchema } from '@investment/application/dto/InvestmentCommon';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// Spec 165 FR 11: received incomes of an owner's assets in the given months, converted to BRL at stored FX closes.
export const GetReinvestmentTotalsSchema = z.object({
  months: z.array(MonthSchema).min(1),
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
});
export type GetReinvestmentTotalsInput = z.input<typeof GetReinvestmentTotalsSchema>;
export interface ReinvestmentMonthTotal {
  missingFxCount: number;
  month: string;
  totalCents: number;
}

// Spec 172 FR 6: what the owner's assets are planned to pay in the given months (incomes not received, income series
// occurrences and pending suggestions), converted to BRL at the latest stored FX close on or before `today`.
export const GetPlannedIncomesByMonthSchema = z.object({
  months: z.array(MonthSchema).min(1),
  owner: z.enum(OwnerType),
  ownerId: IdSchema,
  today: CalendarDateSchema,
});
export type GetPlannedIncomesByMonthInput = z.input<typeof GetPlannedIncomesByMonthSchema>;
