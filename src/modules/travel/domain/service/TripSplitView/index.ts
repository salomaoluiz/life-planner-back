import { GuestExpenseEntity, TripShareEntity } from '@travel/domain/entity/TripSplitEntity';
import {
  HOUSEHOLD_KEY,
  TripShareMode,
  TripShareState,
  TripShareTargetKind,
} from '@travel/domain/enum';
import { allocate } from '@travel/domain/service/ShareAllocation';
import { isSplitAvailable, SplitGroup } from '@travel/domain/service/SplitGroups';
import {
  balance,
  BalanceTarget,
  GroupBalance,
  PersonBalance,
} from '@travel/domain/service/TripSplitBalance';

// A finance target as finance reports it (spec 159 FR 10), already in BRL cents.
export type ItemState = 'OURS' | 'SHARED' | 'UNDECIDED';
export interface SplitItem {
  amountBrl: number;
  amountsAdjusted: boolean;
  categoryId: null | string;
  date: string;
  description: string;
  estimated: boolean;
  guest?: { amount: number; currency: string; fxRate: null | string; paidByTravelerId: string };
  mode: null | TripShareMode;
  ourShare: number;
  parts: { shared: number; total: number } | null;
  payer: string;
  people: { amount: null | number; part: number; travelerId: string; weight: null | number }[];
  projected: boolean;
  state: ItemState;
  target: { id: string; kind: TripShareTargetKind };
}
export interface SplitView {
  balance: { groups: GroupBalance[]; people: PersonBalance[] };
  counts: { guestExpenses: number; ours: number; shared: number; undecided: number };
  items: SplitItem[];
  totals: {
    divided: number;
    estimatedCount: number;
    householdCost: number;
    paidByOthers: number;
    projectedShared: number;
  };
}
export interface SplitViewInput {
  groups: SplitGroup[];
  guestExpenses: GuestExpenseEntity[];
  positions: Map<string, number>;
  shares: TripShareEntity[];
  targets: ViewTarget[];
}
export interface ViewTarget {
  amountBrl: number;
  categoryId: null | string;
  date: string;
  description: string;
  estimated: boolean;
  id: string;
  kind: TripShareTargetKind;
  parentSplitId?: string;
  partCount?: number;
  projected: boolean;
}

function newestFirst(a: SplitItem, b: SplitItem): number {
  return a.date === b.date ? b.target.id.localeCompare(a.target.id) : b.date.localeCompare(a.date);
}
function partsSummary(
  target: ViewTarget,
  partsOf: Map<string, ViewTarget[]>,
  shares: Map<string, TripShareEntity>,
): { shared: number; total: number } | null {
  if (target.kind !== TripShareTargetKind.SPLIT) {
    return null;
  }

  return {
    shared: (partsOf.get(target.id) ?? []).filter((part) =>
      shares.has(shareKey(part.kind, part.id)),
    ).length,
    total: target.partCount ?? 0,
  };
}
function shareKey(kind: TripShareTargetKind, id: string): string {
  return `${kind}:${id}`;
}

// Spec 159 FR 7 to 11, 19 to 21, 24: the items (one per target, a split offered whole or by part), the balances and
// the totals, all computed on read from the targets, the shares and the guest expenses.
export function buildSplitView(input: SplitViewInput): SplitView {
  const household = input.groups.find((group) => group.key === HOUSEHOLD_KEY)?.travelerIds ?? [];
  const householdSet = new Set(household);
  const groupOf = new Map<string, SplitGroup>();

  for (const group of input.groups) {
    group.travelerIds.forEach((id) => groupOf.set(id, group));
  }

  const shares = new Map(
    input.shares.map((share) => [shareKey(share.target.kind, share.target.id), share]),
  );
  const partsOf = new Map<string, ViewTarget[]>();

  for (const target of input.targets) {
    if (target.parentSplitId) {
      partsOf.set(target.parentSplitId, [...(partsOf.get(target.parentSplitId) ?? []), target]);
    }
  }

  // FR 11: a split is shared whole OR by part; the other view of it is ignored.
  const effective = input.targets.filter((target) => {
    if (target.parentSplitId) {
      return (
        !shares.has(shareKey(TripShareTargetKind.SPLIT, target.parentSplitId)) &&
        (partsOf.get(target.parentSplitId) ?? []).some((part) =>
          shares.has(shareKey(part.kind, part.id)),
        )
      );
    }
    if (target.kind === TripShareTargetKind.SPLIT) {
      return (
        !(partsOf.get(target.id) ?? []).some((part) => shares.has(shareKey(part.kind, part.id))) ||
        shares.has(shareKey(target.kind, target.id))
      );
    }

    return true;
  });
  const items: SplitItem[] = [];
  const balanceTargets: BalanceTarget[] = [];
  let householdCost = 0;
  let divided = 0;
  let estimatedCount = 0;
  let projectedShared = 0;

  for (const target of effective) {
    const share = shares.get(shareKey(target.kind, target.id));
    const state: ItemState = share ? (share.state as ItemState) : 'UNDECIDED';
    const counted = target.projected ? 0 : target.amountBrl;
    let people: SplitItem['people'] = [];
    let ourShare = counted;

    if (share && share.state === TripShareState.SHARED && share.mode) {
      const allocation = allocate({
        amount: counted,
        mode: share.mode,
        payerGroupTravelerIds: household,
        people: share.people.map((person) => ({
          ...person,
          position: input.positions.get(person.travelerId) ?? 0,
        })),
      });

      people = share.people.map((person) => ({
        amount: person.amount,
        part: allocation.find((row) => row.travelerId === person.travelerId)?.part ?? 0,
        travelerId: person.travelerId,
        weight: person.weight,
      }));
      ourShare = people
        .filter((person) => householdSet.has(person.travelerId))
        .reduce((sum, person) => sum + person.part, 0);
      divided += counted;

      if (target.estimated) {
        estimatedCount += 1;
      }
      if (target.projected) {
        projectedShared += 1;
      } else {
        balanceTargets.push({
          amountBrl: counted,
          parts: people.map(({ part, travelerId }) => ({ part, travelerId })),
          payerGroupKey: HOUSEHOLD_KEY,
        });
      }
    }

    householdCost += ourShare;
    items.push({
      amountBrl: target.amountBrl,
      amountsAdjusted:
        share?.mode === TripShareMode.AMOUNTS &&
        share.people.reduce((sum, person) => sum + (person.amount ?? 0), 0) !== counted,
      categoryId: target.categoryId,
      date: target.date,
      description: target.description,
      estimated: target.estimated,
      mode: share?.mode ?? null,
      ourShare,
      parts: partsSummary(target, partsOf, shares),
      payer: HOUSEHOLD_KEY,
      people,
      projected: target.projected,
      state,
      target: { id: target.id, kind: target.kind },
    });
  }

  let paidByOthers = 0;

  for (const expense of input.guestExpenses) {
    const share = shares.get(shareKey(TripShareTargetKind.GUEST_EXPENSE, expense.id));
    const payerGroup = groupOf.get(expense.paidByTravelerId);
    const payerKey = payerGroup?.key ?? HOUSEHOLD_KEY;
    let people: SplitItem['people'] = [];
    let ourShare = 0;

    if (share?.mode) {
      const allocation = allocate({
        amount: expense.amountBrl,
        mode: share.mode,
        payerGroupTravelerIds: payerGroup?.travelerIds ?? [],
        people: share.people.map((person) => ({
          ...person,
          position: input.positions.get(person.travelerId) ?? 0,
        })),
      });

      people = share.people.map((person) => ({
        amount: person.amount,
        part: allocation.find((row) => row.travelerId === person.travelerId)?.part ?? 0,
        travelerId: person.travelerId,
        weight: person.weight,
      }));
      ourShare = people
        .filter((person) => householdSet.has(person.travelerId))
        .reduce((sum, person) => sum + person.part, 0);
      divided += expense.amountBrl;
      paidByOthers += expense.amountBrl;
      balanceTargets.push({
        amountBrl: expense.amountBrl,
        parts: people.map(({ part, travelerId }) => ({ part, travelerId })),
        payerGroupKey: payerKey,
        payerTravelerId: expense.paidByTravelerId,
      });
    }

    householdCost += ourShare;
    items.push({
      amountBrl: expense.amountBrl,
      amountsAdjusted:
        share?.mode === TripShareMode.AMOUNTS &&
        share.people.reduce((sum, person) => sum + (person.amount ?? 0), 0) !== expense.amountBrl,
      categoryId: expense.categoryId,
      date: expense.date,
      description: expense.description,
      estimated: false,
      guest: {
        amount: expense.amount,
        currency: expense.currency,
        fxRate: expense.fxRate,
        paidByTravelerId: expense.paidByTravelerId,
      },
      mode: share?.mode ?? null,
      ourShare,
      parts: null,
      payer: payerKey,
      people,
      projected: false,
      state: 'SHARED',
      target: { id: expense.id, kind: TripShareTargetKind.GUEST_EXPENSE },
    });
  }

  const finance = items.filter((item) => item.target.kind !== TripShareTargetKind.GUEST_EXPENSE);

  return {
    balance: balance({ groups: input.groups, targets: balanceTargets }),
    counts: {
      guestExpenses: input.guestExpenses.length,
      ours: finance.filter((item) => item.state === 'OURS').length,
      shared: finance.filter((item) => item.state === 'SHARED').length,
      undecided: finance.filter((item) => item.state === 'UNDECIDED').length,
    },
    items: items.sort(newestFirst),
    totals: { divided, estimatedCount, householdCost, paidByOthers, projectedShared },
  };
}

export { isSplitAvailable };
