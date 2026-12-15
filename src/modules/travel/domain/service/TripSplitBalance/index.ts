import { SplitGroup } from '@travel/domain/service/SplitGroups';

export interface BalanceTarget {
  amountBrl: number;
  payerGroupKey: string;
  // Guest expenses: the guest who paid (per-person "paid").
  parts: { part: number; travelerId: string }[];
  payerTravelerId?: null | string;
}
export interface GroupBalance {
  key: string;
  net: number;
  paid: number;
  share: number;
}
export interface PersonBalance {
  paid: number;
  share: number;
  travelerId: string;
}

// Spec 159 FR 20: paid = what the group put in, share = its people's parts, net = paid − share (positive: to
// receive). Only SHARED targets are passed; the nets of all groups sum to zero because the parts of a target sum to
// its amount. A statement against the pot, not a debt graph (FR 21).
export function balance(input: { groups: SplitGroup[]; targets: BalanceTarget[] }): {
  groups: GroupBalance[];
  people: PersonBalance[];
} {
  const groupOf = new Map<string, string>();
  const groups = new Map<string, GroupBalance>();
  const people = new Map<string, PersonBalance>();

  for (const group of input.groups) {
    groups.set(group.key, { key: group.key, net: 0, paid: 0, share: 0 });

    for (const id of group.travelerIds) {
      groupOf.set(id, group.key);
      people.set(id, { paid: 0, share: 0, travelerId: id });
    }
  }

  for (const target of input.targets) {
    const payer = groups.get(target.payerGroupKey);

    if (payer) {
      payer.paid += target.amountBrl;
    }

    const payerPerson = target.payerTravelerId ? people.get(target.payerTravelerId) : undefined;

    if (payerPerson) {
      payerPerson.paid += target.amountBrl;
    }

    for (const { part, travelerId } of target.parts) {
      const person = people.get(travelerId);
      const group = groups.get(groupOf.get(travelerId) ?? '');

      if (person && group) {
        person.share += part;
        group.share += part;
      }
    }
  }

  const result = [...groups.values()].map((group) => ({ ...group, net: group.paid - group.share }));

  return { groups: result, people: [...people.values()] };
}
