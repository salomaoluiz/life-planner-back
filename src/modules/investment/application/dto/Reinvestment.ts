import { z } from 'zod';

import { IdSchema } from '@investment/application/dto/InvestmentCommon';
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
