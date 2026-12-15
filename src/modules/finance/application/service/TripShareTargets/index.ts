import { signOf, toBrl } from '@finance/application/service/TripDetailRow';
import { TripRow } from '@finance/domain/entity/TripLink';
import { SystemCategoryKey } from '@finance/domain/enum';
import { isOutsideTotal } from '@finance/domain/service/TripTotals';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type ShareTargetKind = 'INSTALLMENT_PLAN' | 'RECURRENCE' | 'SPLIT' | 'TRANSACTION';

// Spec 159 FR 10: the unit that carries one share, with its amount in BRL cents (expense positive, income negative).
export interface ShareTarget {
  amountBrl: number;
  categoryId: null | string;
  date: string;
  description: string;
  estimated: boolean;
  id: string;
  kind: ShareTargetKind;
  owner: OwnerType;
  ownerId: string;
  // Installments of a plan, occurrences of a series, parts of a split.
  partCount?: number;
  // A part of a split: the split it belongs to (shared by part, never with the whole, FR 11).
  parentSplitId?: string;
  // Only card purchases still projected: the amount counts once confirmed (FR 12).
  projected: boolean;
}
export interface ShareTargets {
  // Spec 159 FR 12: ids (rows and transfer groups) that exist in the trip but can never be shared.
  blocked: string[];
  // `currency|date` pairs without a rate: their targets are left out until a rate exists (FR 19).
  missingRate: string[];
  targets: ShareTarget[];
}

interface Priced {
  brl: number;
  row: TripRow;
}

// FR 12: transfers (and their fees) are never shareable; system rows other than the split adjustment are not linked.
function earliest(rows: Priced[]): TripRow {
  return rows.reduce((best, item) => (item.row.date < best.date ? item.row : best), rows[0].row);
}
function isShareable(row: TripRow): boolean {
  if (isOutsideTotal(row) || row.transferId !== null) {
    return false;
  }

  return row.systemKey === null || row.systemKey === SystemCategoryKey.SPLIT_ADJUSTMENT;
}
function latest(rows: Priced[]): TripRow {
  return rows.reduce((best, item) => (item.row.date > best.date ? item.row : best), rows[0].row);
}
function toTarget(
  kind: ShareTargetKind,
  id: string,
  rows: Priced[],
  base: TripRow,
  extra: Partial<ShareTarget> = {},
): ShareTarget {
  const effective = rows.filter((item) => !item.row.projected);

  return {
    amountBrl: effective.reduce((sum, item) => sum + item.brl, 0),
    categoryId: base.categoryId || null,
    date: base.date,
    description: kind === 'SPLIT' ? (base.splitDescription ?? base.description) : base.description,
    estimated: rows.some((item) => item.row.amountEstimated),
    id,
    kind,
    owner: base.owner,
    ownerId: base.ownerId,
    projected: effective.length === 0,
    ...extra,
  };
}

// FR 10, 19: groups the trip's rows into targets. A plan is the sum of its installments, a series the sum of its REAL
// occurrences (projections never count), a split is offered whole AND by part. Rows with no rate are reported.
export function buildShareTargets(rows: TripRow[], rates: Map<string, string>): ShareTargets {
  const missing = new Set<string>();
  const plans = new Map<string, Priced[]>();
  const series = new Map<string, Priced[]>();
  const splits = new Map<string, Priced[]>();
  const targets: ShareTarget[] = [];
  const blocked = new Set<string>();

  for (const row of rows) {
    if (!isShareable(row)) {
      blocked.add(row.id);

      if (row.transferId) {
        blocked.add(row.transferId);
      }

      continue;
    }

    const rate = row.local?.fxRate ?? rates.get(`${row.currency}|${row.date}`) ?? null;
    const brl = toBrl(row.value, row.currency, rate);

    if (brl === null) {
      missing.add(`${row.currency}|${row.date}`);
      continue;
    }

    const priced = { brl: signOf(row) * brl, row };

    if (row.installmentPlanId) {
      plans.set(row.installmentPlanId, [...(plans.get(row.installmentPlanId) ?? []), priced]);
    } else if (row.recurrenceId) {
      series.set(row.recurrenceId, [...(series.get(row.recurrenceId) ?? []), priced]);
    } else if (row.splitId) {
      splits.set(row.splitId, [...(splits.get(row.splitId) ?? []), priced]);
    } else {
      targets.push(toTarget('TRANSACTION', row.id, [priced], row));
    }
  }

  for (const [id, group] of plans) {
    targets.push(
      toTarget('INSTALLMENT_PLAN', id, group, earliest(group), { partCount: group.length }),
    );
  }

  for (const [id, group] of series) {
    targets.push(toTarget('RECURRENCE', id, group, latest(group), { partCount: group.length }));
  }

  for (const [id, group] of splits) {
    targets.push(toTarget('SPLIT', id, group, earliest(group), { partCount: group.length }));

    for (const part of group) {
      if (part.row.systemKey === null) {
        targets.push(toTarget('TRANSACTION', part.row.id, [part], part.row, { parentSplitId: id }));
      }
    }
  }

  return { blocked: [...blocked].sort(), missingRate: [...missing].sort(), targets };
}
