import { TransactionType } from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 129: one description of one owner in the last 12 months, filled from its most recent transaction.
export interface DescriptionDictionaryEntry {
  accountId?: string;
  categoryId: string;
  count: number;
  creditCardId?: string;
  currency: CurrencyCode;
  description: string;
  // The amount (cents) when the 3 most recent rows share amount and currency.
  fixedAmount?: number;
  // Calendar date (YYYY-MM-DD) of the most recent row.
  lastUsedAt: string;
  owner: OwnerType;
  ownerId: string;
  // Recency-weighted frequency: sum of exp(-ageDays / 60).
  score: number;
  tagIds: string[];
  type: TransactionType;
}
