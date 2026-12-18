import { z } from 'zod';

import {
  AccessibleOwnersSchema,
  InvoiceMonthSchema,
  OwnerIdSchema,
  OwnerTypeSchema,
} from '@finance/application/dto/FinanceCommon';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export const ReinvestmentLocaleSchema = z.enum(['en-US', 'pt-BR']);
export type ReinvestmentLocaleInput = z.infer<typeof ReinvestmentLocaleSchema>;
export interface ReinvestmentPreview {
  amountCents: number;
  missingFxCount: number;
  month: string;
  receivedCents: number;
}
export interface ReinvestmentSettingsView {
  accountId: null | string;
  categoryId: null | string;
  enabled: boolean;
  owner: OwnerType;
  ownerId: string;
  preview: ReinvestmentPreview;
}
export interface SetReinvestmentSettingsResult extends ReinvestmentSettingsView {
  becameEnabled: boolean;
}

export const FindReinvestmentSettingsSchema = z.object({
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
});
export type FindReinvestmentSettingsInput = z.input<typeof FindReinvestmentSettingsSchema>;

export const GetReinvestmentSettingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  month: InvoiceMonthSchema.optional(),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
});
export type GetReinvestmentSettingsInput = z.input<typeof GetReinvestmentSettingsSchema>;

// PUT replaces the defaults: an omitted or null category/account clears it.
export const SetReinvestmentSettingsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  accountId: z.string().min(1).nullable().optional(),
  categoryId: z.string().min(1).nullable().optional(),
  enabled: z.boolean(),
  month: InvoiceMonthSchema.optional(),
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
  userId: z.string().min(1),
});
export type SetReinvestmentSettingsInput = z.input<typeof SetReinvestmentSettingsSchema>;

export const SyncReinvestmentSchema = z.object({
  locale: ReinvestmentLocaleSchema,
  missingFxCount: z.number().int().min(0).default(0),
  month: InvoiceMonthSchema,
  owner: OwnerTypeSchema,
  ownerId: OwnerIdSchema,
  totalCents: z.number().int().min(0),
});
export type SyncReinvestmentInput = z.input<typeof SyncReinvestmentSchema>;
