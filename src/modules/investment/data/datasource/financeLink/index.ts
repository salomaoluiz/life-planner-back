import { Prisma } from '@db/client';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 102 section 14: the investment module writes its linked finance row and the account ledger itself, inside the
// same database transaction as the operation. This mirrors finance's `ledgerDeltas` rule for a PAID row: INCOME adds
// `value`, EXPENSE subtracts it, one atomic increment per account, accounts ordered by id.
export interface LedgerDelta {
  accountId: string;
  delta: number;
}
export interface LinkedRow {
  accountId: string;
  type: 'EXPENSE' | 'INCOME';
  value: number;
}

export const LINKED_SELECT = { account_id: true, paid: true, type: true, value: true } as const;

export async function applyDeltas(
  tx: Prisma.TransactionClient,
  deltas: LedgerDelta[],
): Promise<void> {
  for (const { accountId, delta } of deltas) {
    await tx.financialAccount.update({
      data: { ledger_balance: { increment: delta } },
      where: { id: accountId },
    });
  }
}

// Reversing `before` and applying `after`, netted per account, zero dropped, ascending account id.
export interface LockedAssetOwner {
  owner: OwnerType;
  ownerId: string;
}

export function ledgerDeltasFor(before?: LinkedRow, after?: LinkedRow): LedgerDelta[] {
  const totals = new Map<string, number>();

  if (before) {
    totals.set(before.accountId, (totals.get(before.accountId) ?? 0) - signed(before));
  }
  if (after) {
    totals.set(after.accountId, (totals.get(after.accountId) ?? 0) + signed(after));
  }

  return toDeltas(totals);
}
export async function lockAccounts(tx: Prisma.TransactionClient, ids: string[]): Promise<void> {
  const unique = [...new Set(ids)].sort();

  if (unique.length === 0) {
    return;
  }

  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM "financial_accounts" WHERE "id" IN (${Prisma.join(unique)}) ORDER BY "id" FOR UPDATE`,
  );
}
// Spec 165: the same lock statement also returns the owner of the asset, so the reinvestment sync of an income write
// adds no query for it.
export async function lockAsset(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<LockedAssetOwner | undefined> {
  const rows = await tx.$queryRaw<{ owner: string; owner_id: string }[]>(
    Prisma.sql`SELECT "owner"::text AS "owner", "owner_id" FROM "investment_assets" WHERE "id" = ${id} FOR UPDATE`,
  );
  const row = Array.isArray(rows) ? rows[0] : undefined;

  return row
    ? { owner: OwnerType[row.owner as keyof typeof OwnerType], ownerId: row.owner_id }
    : undefined;
}

// Net of many rows (asset delete): the reversal of each row.
export function reversalDeltas(rows: LinkedRow[]): LedgerDelta[] {
  const totals = new Map<string, number>();

  for (const row of rows) {
    totals.set(row.accountId, (totals.get(row.accountId) ?? 0) - signed(row));
  }

  return toDeltas(totals);
}

function signed(row: LinkedRow): number {
  return row.type === 'INCOME' ? row.value : -row.value;
}
function toDeltas(totals: Map<string, number>): LedgerDelta[] {
  return [...totals.entries()]
    .filter(([, delta]) => delta !== 0)
    .map(([accountId, delta]) => ({ accountId, delta }))
    .sort((a, b) => a.accountId.localeCompare(b.accountId));
}

// The finance row of an operation as the ledger rule needs it; undefined without an account.
export function toLinkedRow(
  row: { account_id: null | string; type: string; value: number } | null,
): LinkedRow | undefined {
  if (!row || !row.account_id) {
    return undefined;
  }

  return {
    accountId: row.account_id,
    type: row.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
    value: row.value,
  };
}
