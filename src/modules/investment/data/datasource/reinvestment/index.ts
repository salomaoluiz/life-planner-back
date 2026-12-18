import { LockedAssetOwner } from '@investment/data/datasource/financeLink';
import { IReinvestmentSync } from '@investment/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Maps a row from `investment_assets` (Prisma enum as text) to the shared owner of the port.
export interface ReinvestmentMonthRef {
  month: string;
  owner: LockedAssetOwner;
}

export function lockedOwnerOf(row: { owner: string; owner_id: string }): LockedAssetOwner {
  return {
    owner: OwnerType[row.owner as keyof typeof OwnerType],
    ownerId: row.owner_id,
  };
}

// Spec 165 FR 15: calls the finance recalculation port for each owner with its affected months (deduped, sorted) in
// one call. Nothing is called without a port, an owner or a month, or when the write did not change a received income.
export async function syncReinvestmentMonths(
  sync: IReinvestmentSync | undefined,
  params: { actorUserId?: string; refs: ReinvestmentMonthRef[] },
): Promise<void> {
  if (!sync || params.refs.length === 0) {
    return;
  }

  const byOwner = new Map<string, { months: Set<string>; owner: LockedAssetOwner }>();

  for (const ref of params.refs) {
    const key = `${ref.owner.owner}|${ref.owner.ownerId}`;
    const entry = byOwner.get(key) ?? { months: new Set<string>(), owner: ref.owner };

    entry.months.add(ref.month);
    byOwner.set(key, entry);
  }

  for (const entry of byOwner.values()) {
    await sync.sync({
      ...(params.actorUserId ? { actorUserId: params.actorUserId } : {}),
      months: [...entry.months].sort(),
      owner: entry.owner.owner,
      ownerId: entry.owner.ownerId,
    });
  }
}
