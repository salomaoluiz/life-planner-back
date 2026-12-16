import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { EstimatedRow } from '@finance/domain/entity/TripClosing';
import { InvoiceStatus } from '@finance/domain/enum';
import { buildInvoiceFor } from '@finance/domain/service/InvoiceCalculator';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 163 FR 4: the estimated rows of a trip the user can write, grouped by card invoice and by account, plus the
// personal rows of other members as a name and a count (never their amounts).
export interface EstimatedGroup {
  accountId?: string;
  closingDate?: string;
  count: number;
  creditCardId?: string;
  dueDate?: string;
  estimatedBrl: number;
  invoiceMonth?: string;
  key: string;
  kind: EstimatedGroupKind;
  name: string;
  rows: EstimatedRow[];
  state?: EstimatedGroupState;
}
export type EstimatedGroupKind = 'ACCOUNT' | 'CARD';
export interface EstimatedGroups {
  count: number;
  estimatedBrl: number;
  groups: EstimatedGroup[];
  others: { count: number; userId: string }[];
  othersCount: number;
}
export type EstimatedGroupState = 'CLOSED' | 'OPEN' | 'PAID';

const STATE_ORDER: Record<EstimatedGroupState, number> = { CLOSED: 0, OPEN: 1, PAID: 2 };

export function buildEstimatedGroups(
  rows: EstimatedRow[],
  owners: OwnerAccess[],
  userId: string,
  today: string,
): EstimatedGroups {
  const mine: EstimatedRow[] = [];
  const others = new Map<string, number>();

  for (const row of rows) {
    if (row.owner === OwnerType.USER && row.ownerId !== userId) {
      others.set(row.ownerId, (others.get(row.ownerId) ?? 0) + 1);
    } else if (owners.some((owner) => owner.owner === row.owner && owner.ownerId === row.ownerId)) {
      mine.push(row);
    }
  }

  const groups = new Map<string, EstimatedGroup>();

  for (const row of mine) {
    const key = groupKeyOf(row);

    if (!key) {
      continue;
    }

    const group = groups.get(key) ?? newGroup(key, row, today);

    group.rows.push(row);
    group.count += 1;
    group.estimatedBrl += row.value;
    groups.set(key, group);
  }

  const ordered = [...groups.values()].sort(compareGroups);

  return {
    count: ordered.reduce((sum, group) => sum + group.count, 0),
    estimatedBrl: ordered.reduce((sum, group) => sum + group.estimatedBrl, 0),
    groups: ordered,
    others: [...others.entries()].map(([id, count]) => ({ count, userId: id })),
    othersCount: [...others.values()].reduce((sum, count) => sum + count, 0),
  };
}
export function groupKeyOf(
  row: Pick<EstimatedRow, 'accountId' | 'card' | 'invoiceMonth'>,
): null | string {
  if (row.card && row.invoiceMonth) {
    return `CARD:${row.card.id}:${row.invoiceMonth}`;
  }

  return row.accountId ? `ACCOUNT:${row.accountId}` : null;
}

function compareGroups(a: EstimatedGroup, b: EstimatedGroup): number {
  if (a.kind !== b.kind) {
    return a.kind === 'CARD' ? -1 : 1;
  }
  if (a.kind === 'ACCOUNT') {
    return a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
  }

  return (
    STATE_ORDER[a.state as EstimatedGroupState] - STATE_ORDER[b.state as EstimatedGroupState] ||
    (a.closingDate ?? '').localeCompare(b.closingDate ?? '') ||
    a.key.localeCompare(b.key)
  );
}
function newGroup(key: string, row: EstimatedRow, today: string): EstimatedGroup {
  if (!row.card || !row.invoiceMonth) {
    return {
      accountId: row.accountId ?? undefined,
      count: 0,
      estimatedBrl: 0,
      key,
      kind: 'ACCOUNT',
      name: row.accountName ?? '',
      rows: [],
    };
  }

  const invoice = buildInvoiceFor(
    {
      closingDay: row.card.closingDay,
      createdAt: row.card.createdAt,
      dueDay: row.card.dueDay,
      limit: row.card.limit,
      paymentDay: row.card.paymentDay ?? undefined,
    },
    row.invoiceMonth,
    [],
    [],
    today,
  );
  let state: EstimatedGroupState = invoice.status === InvoiceStatus.OPEN ? 'OPEN' : 'CLOSED';

  if (row.invoicePaid) {
    state = 'PAID';
  }

  return {
    closingDate: invoice.closingDate,
    count: 0,
    creditCardId: row.card.id,
    dueDate: invoice.dueDate,
    estimatedBrl: 0,
    invoiceMonth: row.invoiceMonth,
    key,
    kind: 'CARD',
    name: row.card.title,
    rows: [],
    state,
  };
}
