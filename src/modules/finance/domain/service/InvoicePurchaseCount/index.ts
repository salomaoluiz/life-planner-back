import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import { TransactionType } from '@finance/domain/enum';

// Spec 130 FR 4: the purchases of an invoice, a split counted ONCE (same rule as the stored `purchase_count`:
// `COUNT(DISTINCT COALESCE(split_id, id))`). Credits and projected rows are not purchases.
export function countPurchases(rows: TransactionEntity[]): number {
  return new Set(
    rows
      .filter((row) => row.type === TransactionType.EXPENSE && !row.projected)
      .map((row) => row.splitId ?? row.id),
  ).size;
}
