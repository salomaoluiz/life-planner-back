import { z } from 'zod';

import { AccessibleOwnersSchema } from '@investment/application/dto/InvestmentCommon';
import { MarketDataProvider } from '@investment/domain/enum/MarketData';

export const GetDataSourcesSchema = z.object({ accessibleOwners: AccessibleOwnersSchema });
export type GetDataSourcesInput = z.input<typeof GetDataSourcesSchema>;

export const TestDataSourceSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  provider: z.enum(MarketDataProvider),
  userId: z.string().min(1),
});
export type TestDataSourceInput = z.input<typeof TestDataSourceSchema>;
