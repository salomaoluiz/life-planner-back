import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { MarketDataKind, MarketDataProvider } from '@investment/domain/enum/MarketData';

// Spec 132 section 7: no tokens, no URLs, no owners or asset ids anywhere in this payload.
const ProviderApiSchema = z.strictObject({
  calls: z.number().int(),
  jobSharePercent: z.number().int().nullable(),
  lastError: z.string().nullable(),
  lastErrorAt: z.iso.datetime().nullable(),
  lastSuccessAt: z.iso.datetime().nullable(),
  limit: z.number().int().nullable(),
  official: z.boolean(),
  provider: z.enum(MarketDataProvider),
  serves: z.array(z.enum(MarketDataKind)),
  status: z.enum(['ACTIVE', 'DISABLED', 'EXHAUSTED', 'FAILING', 'RESERVED', 'STANDBY']),
});
const KindApiSchema = z.strictObject({
  chain: z.array(z.enum(MarketDataProvider)),
  kind: z.enum(MarketDataKind),
  lastAnsweredAt: z.iso.datetime().nullable(),
  lastProvider: z.enum(MarketDataProvider).nullable(),
  market: z.string(),
});

export const DataSourcesApiSchema = z.strictObject({
  kinds: z.array(KindApiSchema),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  providers: z.array(ProviderApiSchema),
  resetsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const DataSourceTestApiSchema = z.strictObject({
  error: z.string().nullable(),
  latencyMs: z.number().int(),
  ok: z.boolean(),
});
export const DataSourceParamSchema = z.strictObject({ provider: z.enum(MarketDataProvider) });

export type DataSourcesOutputType = z.infer<typeof DataSourcesApiSchema>;
export type DataSourceTestOutputType = z.infer<typeof DataSourceTestApiSchema>;

export class DataSourcesOutput extends createZodDto(DataSourcesApiSchema) {}
export class DataSourceTestOutput extends createZodDto(DataSourceTestApiSchema) {}
