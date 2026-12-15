import { GroupBalance } from '@travel/domain/service/TripSplitBalance';

export interface SettledGroupBalance extends GroupBalance {
  paidOut: number;
  received: number;
  settled: boolean;
  splitNet: number;
}
export interface SettlementAmount {
  amountBrl: number;
  fromKey: string;
  toKey: string;
}

// Spec 160 FR 16: net = splitNet + paidOut − received over the non-internal settlements. The nets still sum to zero
// because every settlement adds to one group and takes the same amount from another.
export function applySettlements(input: {
  groups: GroupBalance[];
  settlements: SettlementAmount[];
}): {
  groups: SettledGroupBalance[];
} {
  const groups = new Map<string, SettledGroupBalance>(
    input.groups.map((group) => [
      group.key,
      { ...group, paidOut: 0, received: 0, settled: false, splitNet: group.net },
    ]),
  );

  for (const settlement of input.settlements) {
    const from = groups.get(settlement.fromKey);
    const to = groups.get(settlement.toKey);

    if (from && to) {
      from.paidOut += settlement.amountBrl;
      to.received += settlement.amountBrl;
    }
  }

  const result = [...groups.values()].map((group) => {
    const net = group.splitNet + group.paidOut - group.received;

    return { ...group, net, settled: net === 0 };
  });

  return { groups: result };
}
