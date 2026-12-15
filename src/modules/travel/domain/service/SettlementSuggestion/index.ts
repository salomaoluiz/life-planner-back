import { HOUSEHOLD_KEY } from '@travel/domain/enum';

export interface NetRow {
  key: string;
  net: number;
  position: number;
}
export interface SuggestedPayment {
  amount: number;
  from: string;
  to: string;
}

function order(a: NetRow, b: NetRow): number {
  if (a.key === HOUSEHOLD_KEY || b.key === HOUSEHOLD_KEY) {
    return a.key === HOUSEHOLD_KEY ? -1 : 1;
  }

  return a.position - b.position;
}

// Spec 160 FR 17: greedy, largest debtor against largest creditor, ties household first then group position.
// With n groups it returns at most n − 1 payments; one cent counts.
export function suggest(nets: NetRow[]): SuggestedPayment[] {
  const debtors = nets
    .filter((row) => row.net < 0)
    .map((row) => ({ ...row, left: -row.net }))
    .sort((a, b) => b.left - a.left || order(a, b));
  const creditors = nets
    .filter((row) => row.net > 0)
    .map((row) => ({ ...row, left: row.net }))
    .sort((a, b) => b.left - a.left || order(a, b));
  const payments: SuggestedPayment[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    const debtor = debtors[0];
    const creditor = creditors[0];
    const amount = Math.min(debtor.left, creditor.left);

    payments.push({ amount, from: debtor.key, to: creditor.key });
    debtor.left -= amount;
    creditor.left -= amount;

    if (debtor.left === 0) {
      debtors.shift();
    }
    if (creditor.left === 0) {
      creditors.shift();
    }

    debtors.sort((a, b) => b.left - a.left || order(a, b));
    creditors.sort((a, b) => b.left - a.left || order(a, b));
  }

  // Listed by the debtor's group position, the order the cards show (acceptance example of spec 160).
  const positionOf = new Map(nets.map((row) => [row.key, row]));

  return payments.sort((a, b) => {
    const left = positionOf.get(a.from);
    const right = positionOf.get(b.from);

    return left && right ? order(left, right) : 0;
  });
}

// Spec 160 FR 15: the waived settlements that zero one group's debt, one per creditor in suggestion order.
export function planWaive(input: {
  groupKey: string;
  nets: NetRow[];
}): { amount: number; to: string }[] {
  return suggest(input.nets)
    .filter((payment) => payment.from === input.groupKey)
    .map((payment) => ({ amount: payment.amount, to: payment.to }));
}
