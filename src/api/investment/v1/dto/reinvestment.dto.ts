import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const MonthApiSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const PreviewApiSchema = z.strictObject({
  amountCents: z.number().int(),
  missingFxCount: z.number().int(),
  month: MonthApiSchema,
  receivedCents: z.number().int(),
});

// Spec 165 section 7: `{ ownerId, owner, enabled, categoryId, accountId }` plus this month's preview.
export const ReinvestmentSettingsApiSchema = z.strictObject({
  accountId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  enabled: z.boolean(),
  owner: z.enum(OwnerType),
  ownerId: z.uuid(),
  preview: PreviewApiSchema,
});
export const ReinvestmentSettingsQuerySchema = z.object({ ownerId: z.uuid().optional() });
export const SetReinvestmentSettingsBodySchema = z.strictObject({
  accountId: z.uuid().nullable().optional(),
  categoryId: z.uuid().nullable().optional(),
  enabled: z.boolean(),
});

export type ReinvestmentSettingsBodyType = z.infer<typeof SetReinvestmentSettingsBodySchema>;
export type ReinvestmentSettingsOutputType = z.infer<typeof ReinvestmentSettingsApiSchema>;

export class ReinvestmentSettingsOutput extends createZodDto(ReinvestmentSettingsApiSchema) {}
