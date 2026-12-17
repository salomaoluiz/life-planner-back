import { z } from 'zod';

import { AccessibleOwnersSchema } from '@finance/application/dto/FinanceCommon';

// Spec 163 FR 11: exactly one of `base` (BRL cents without IOF), `rate` (decimal string) or `accept` per item.
const ItemSchema = z
  .object({
    accept: z.literal(true).optional(),
    base: z.number().int().optional(),
    id: z.string().min(1),
    rate: z.string().optional(),
  })
  .refine(
    (item) =>
      [item.accept, item.base, item.rate].filter((field) => field !== undefined).length === 1,
    { message: 'Send exactly one of base, rate or accept' },
  );

export const ConfirmEstimatedAmountsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  iofBp: z.number().int().min(0).max(2000).optional(),
  items: z.array(ItemSchema).min(1).max(200),
});

export type ConfirmEstimatedAmountsInput = z.input<typeof ConfirmEstimatedAmountsSchema>;
