import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type FinanceInboxItemRow = {
  account_id: null | string;
  amount: number;
  asset_id?: null | string;
  category_id: null | string;
  created_at: Date;
  created_by: null | string;
  credit_card_id: null | string;
  currency: string;
  date: Date;
  dedup_key: null | string;
  description: string;
  discarded_amount: null | number;
  discarded_at: Date | null;
  discarded_by: null | string;
  financing_id?: null | string;
  goal_id?: null | string;
  id: string;
  kind: string;
  missing_fx_count: number;
  month: Date | null;
  owner: string;
  owner_id: string;
  recorded_at: Date | null;
  recorded_by: null | string;
  source: string;
  source_text: null | string;
  status: string;
  to_account_id?: null | string;
  token?: { name: string } | null;
  token_id: null | string;
  transaction_id: null | string;
  updated_at: Date;
};

// Spec 165: snake_case row (with the optional token join) -> entity. Calendar `date` and `month` stay `YYYY-MM-DD`.
export class FinanceInboxMapper {
  static toDomain(raw: FinanceInboxItemRow): FinanceInboxItemEntity {
    return new FinanceInboxItemEntity({
      accountId: raw.account_id,
      amount: raw.amount,
      assetId: raw.asset_id,
      categoryId: raw.category_id,
      createdAt: raw.created_at,
      createdBy: raw.created_by,
      creditCardId: raw.credit_card_id,
      currency: raw.currency as CurrencyCode,
      date: toCalendarDate(raw.date),
      dedupKey: raw.dedup_key,
      description: raw.description,
      discardedAmount: raw.discarded_amount,
      discardedAt: raw.discarded_at,
      discardedBy: raw.discarded_by,
      financingId: raw.financing_id,
      goalId: raw.goal_id,
      id: raw.id,
      kind: FinanceInboxKind[raw.kind as keyof typeof FinanceInboxKind],
      missingFxCount: raw.missing_fx_count,
      month: raw.month ? toCalendarDate(raw.month) : null,
      owner: OwnerType[raw.owner as keyof typeof OwnerType],
      ownerId: raw.owner_id,
      recordedAt: raw.recorded_at,
      recordedBy: raw.recorded_by,
      source: FinanceInboxSource[raw.source as keyof typeof FinanceInboxSource],
      sourceText: raw.source_text,
      status: FinanceInboxStatus[raw.status as keyof typeof FinanceInboxStatus],
      toAccountId: raw.to_account_id,
      tokenId: raw.token_id,
      tokenName: raw.token?.name ?? null,
      transactionId: raw.transaction_id,
      updatedAt: raw.updated_at,
    });
  }
}
