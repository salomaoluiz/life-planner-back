import { TripSettlementEntity } from '@travel/domain/entity/TripSettlementEntity';
import { HOUSEHOLD_KEY } from '@travel/domain/enum';
import { isInternal, resolveSide } from '@travel/domain/service/SettlementSides';
import { suggest, SuggestedPayment } from '@travel/domain/service/SettlementSuggestion';
import { SplitGroup } from '@travel/domain/service/SplitGroups';
import {
  applySettlements,
  SettledGroupBalance,
} from '@travel/domain/service/TripSettlementBalance';
import { GroupBalance } from '@travel/domain/service/TripSplitBalance';

export interface ResolvedSettlement {
  amountBrl: number;
  fromKey: null | string;
  id: string;
  internal: boolean;
  toKey: null | string;
}
export interface SettlementSummary {
  allSettled: boolean;
  count: number;
  last: {
    amountBrl: number;
    date: string;
    from: null | string;
    id: string;
    to: null | string;
  } | null;
  leftToSettle: number;
  paid: number;
  received: number;
  suggestion: SuggestedPayment[];
}
export interface SettlementView {
  groups: SettledGroupBalance[];
  resolved: ResolvedSettlement[];
  summary: SettlementSummary;
}

// Spec 160 FR 16 to 19: the balances after settlements, the minimal suggestion and the settled flags, all computed on
// read. `hasSplitData` = at least one shared target or guest expense exists (FR 18).
export function buildSettlementView(input: {
  balances: GroupBalance[];
  groups: SplitGroup[];
  hasSplitData: boolean;
  settlements: TripSettlementEntity[];
}): SettlementView {
  const resolved: ResolvedSettlement[] = input.settlements.map((settlement) => {
    const fromKey = resolveSide(settlement.from, input.groups);
    const toKey = resolveSide(settlement.to, input.groups);

    return {
      amountBrl: settlement.amountBrl,
      fromKey,
      id: settlement.id,
      internal: isInternal(fromKey, toKey) || fromKey === null || toKey === null,
      toKey,
    };
  });
  const active = resolved.filter((item) => !item.internal);
  const { groups } = applySettlements({
    groups: input.balances,
    settlements: active.map((item) => ({
      amountBrl: item.amountBrl,
      fromKey: item.fromKey as string,
      toKey: item.toKey as string,
    })),
  });
  const positions = new Map(input.groups.map((group, position) => [group.key, position]));
  const suggestion = suggest(
    groups.map((group) => ({
      key: group.key,
      net: group.net,
      position: positions.get(group.key) ?? 0,
    })),
  );
  const household = groups.find((group) => group.key === HOUSEHOLD_KEY);
  const lastSettlement = input.settlements[0];
  const lastResolved = resolved[0];

  return {
    groups,
    resolved,
    summary: {
      allSettled:
        (input.settlements.length > 0 || input.hasSplitData) &&
        groups.every((group) => group.net === 0),
      count: input.settlements.length,
      last: lastSettlement
        ? {
            amountBrl: lastSettlement.amountBrl,
            date: lastSettlement.date,
            from: lastResolved.fromKey,
            id: lastSettlement.id,
            to: lastResolved.toKey,
          }
        : null,
      leftToSettle: groups
        .filter((group) => group.net > 0)
        .reduce((sum, group) => sum + group.net, 0),
      paid: household?.paidOut ?? 0,
      received: household?.received ?? 0,
      suggestion,
    },
  };
}
