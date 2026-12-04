import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

// Spec 145 FR 12: any supported currency except BRL (`400` otherwise).
export const FxRateQuerySchema = z.object({
  currency: z.enum(SUPPORTED_CURRENCIES.filter((code) => code !== 'BRL')),
  date: z.iso.date(),
});

export const FxRateApiSchema = z.strictObject({
  currency: z.string(),
  date: z.string(),
  quotedAt: z.iso.datetime(),
  rate: z.string(),
  source: z.string(),
});

export type FxRateApiOutput = z.infer<typeof FxRateApiSchema>;

export class FxRateOutput extends createZodDto(FxRateApiSchema) {}
