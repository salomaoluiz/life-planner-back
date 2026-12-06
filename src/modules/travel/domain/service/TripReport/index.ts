import { TripPhase, TripStatus } from '@travel/domain/enum';

// Spec 148 FR 3 to 14. Pure: effective rows already in BRL cents (signed: expense positive, income negative) in, the
// report blocks out. Divisions round down to the cent, percentages are basis points rounded to the nearest.
export interface BuildReportInput {
  endDate: string;
  // How many minor units make one unit of the currency (100 for BRL, 1 for JPY).
  minorFactor: (currency: string) => number;
  // Category id → parent id, for every category in the rows.
  parents: Map<string, null | string>;
  rows: ReportRow[];
  startDate: string;
  status: TripStatus;
  today: string;
  travelerCount: number;
  tripCurrency: null | string;
}
export interface ReportCategory {
  amount: number;
  bp: number;
  categoryId: null | string;
  children: { amount: number; categoryId: string }[];
}
export interface ReportCurrency {
  brl: number;
  currency: string;
  original: number;
  rate: null | string;
}
export interface ReportPayer {
  amount: number;
  bp: number;
  kind: 'FAMILY' | 'USER';
  userId: null | string;
}
export interface ReportRow {
  brl: number;
  categoryId: null | string;
  currency: string;
  date: string;
  // Signed amount in the row's own currency, in minor units.
  original: number;
  payerKind: 'FAMILY' | 'USER';
  payerUserId: null | string;
  // A system category (transfer fee, split adjustment...): no category block.
  system: boolean;
}
export interface TripReportResult {
  categories: ReportCategory[];
  currencies: ReportCurrency[];
  days: { amount: number; date: string }[];
  partial: boolean;
  payers: ReportPayer[];
  phases: { after: number; before: number; during: number; duringPerDay: number };
  summary: {
    averageSoFar: null | number;
    days: number;
    perDay: number;
    perPerson: number;
    perPersonPerDay: number;
    total: number;
  };
}

const DAY_MS = 86_400_000;

export function addDays(date: string, amount: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
export function phaseOf(date: string, startDate: string, endDate: string): TripPhase {
  if (date < startDate) {
    return TripPhase.BEFORE;
  }

  return date > endDate ? TripPhase.AFTER : TripPhase.DURING;
}

function bpOf(amount: number, total: number): number {
  return total === 0 ? 0 : Math.round((amount * 10_000) / total);
}
// The top of the category tree; `seen` keeps the walk finite on corrupted data.
export function buildTripReport(input: BuildReportInput): TripReportResult {
  const { endDate, rows, startDate, today } = input;
  const total = rows.reduce((sum, row) => sum + row.brl, 0);
  const days = daysBetween(startDate, endDate) + 1;
  const travelers = Math.max(1, input.travelerCount);
  const phases = { after: 0, before: 0, during: 0 };
  const perDate = new Map<string, number>();
  const roots = new Map<string, ReportCategory>();
  const currencies = new Map<string, ReportCurrency>();
  const payers = new Map<string, ReportPayer>();
  let soFar = 0;

  for (const row of rows) {
    const phase = phaseOf(row.date, startDate, endDate);

    phases[phase.toLowerCase() as 'after' | 'before' | 'during'] += row.brl;

    if (phase === TripPhase.DURING) {
      perDate.set(row.date, (perDate.get(row.date) ?? 0) + row.brl);

      if (row.date <= today) {
        soFar += row.brl;
      }
    }

    const root = row.categoryId && !row.system ? rootOf(row.categoryId, input.parents) : null;
    const rootKey = root ?? 'none';
    const category = roots.get(rootKey) ?? {
      amount: 0,
      bp: 0,
      categoryId: root,
      children: [],
    };

    category.amount += row.brl;

    if (root && row.categoryId && row.categoryId !== root) {
      const child = category.children.find((entry) => entry.categoryId === row.categoryId);

      if (child) {
        child.amount += row.brl;
      } else {
        category.children.push({ amount: row.brl, categoryId: row.categoryId });
      }
    }

    roots.set(rootKey, category);

    const money = currencies.get(row.currency) ?? {
      brl: 0,
      currency: row.currency,
      original: 0,
      rate: null,
    };

    money.brl += row.brl;
    money.original += row.original;
    currencies.set(row.currency, money);

    const payerKey = row.payerKind === 'FAMILY' ? 'FAMILY' : `USER:${row.payerUserId}`;
    const payer = payers.get(payerKey) ?? {
      amount: 0,
      bp: 0,
      kind: row.payerKind,
      userId: row.payerKind === 'USER' ? row.payerUserId : null,
    };

    payer.amount += row.brl;
    payers.set(payerKey, payer);
  }

  const lastDay = today < endDate ? today : endDate;
  const daysList: { amount: number; date: string }[] = [];

  for (let date = startDate; date <= lastDay; date = addDays(date, 1)) {
    daysList.push({ amount: perDate.get(date) ?? 0, date });
  }

  const inProgress = input.status === TripStatus.IN_PROGRESS;
  const elapsed = daysBetween(startDate, today) + 1;
  const averageSoFar =
    inProgress && today >= startDate && today <= endDate ? Math.floor(soFar / elapsed) : null;
  function rank(currency: string): number {
    if (currency === 'BRL') {
      return 0;
    }

    return currency === input.tripCurrency ? 1 : 2;
  }

  return {
    categories: [...roots.values()]
      .map((category) => ({
        ...category,
        bp: bpOf(category.amount, total),
        children: category.children.sort((a, b) => b.amount - a.amount),
      }))
      .sort((a, b) => b.amount - a.amount),
    currencies: [...currencies.values()]
      .map((money) => ({
        ...money,
        rate:
          money.currency === 'BRL'
            ? null
            : rateOf(money.brl, money.original, input.minorFactor(money.currency)),
      }))
      .sort(
        (a, b) =>
          rank(a.currency) - rank(b.currency) ||
          b.brl - a.brl ||
          a.currency.localeCompare(b.currency),
      ),
    days: daysList,
    partial: inProgress || (input.status === TripStatus.PLANNING && rows.length > 0),
    payers: [...payers.values()]
      .map((payer) => ({ ...payer, bp: bpOf(payer.amount, total) }))
      .sort(
        (a, b) => Number(b.kind === 'FAMILY') - Number(a.kind === 'FAMILY') || b.amount - a.amount,
      ),
    phases: { ...phases, duringPerDay: Math.floor(phases.during / days) },
    summary: {
      averageSoFar,
      days,
      perDay: Math.floor(total / days),
      perPerson: Math.floor(total / travelers),
      perPersonPerDay: Math.floor(total / (travelers * days)),
      total,
    },
  };
}

function rateOf(brl: number, original: number, factor: number): null | string {
  if (original === 0) {
    return null;
  }

  return (brl / 100 / (original / factor)).toFixed(4);
}
function rootOf(categoryId: string, parents: Map<string, null | string>): string {
  const seen = new Set<string>();
  let current = categoryId;

  while (!seen.has(current)) {
    seen.add(current);

    const parent = parents.get(current);

    if (!parent) {
      return current;
    }

    current = parent;
  }

  return current;
}
